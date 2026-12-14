-- LP-2027-DEV-005
-- PROPUESTA — aplicación productiva no autorizada.
-- Abastecimiento: extiende/reutiliza purchase_orders y agrega recepciones append-only.
-- NO ejecutar remotamente sin autorización expresa.

create extension if not exists pgcrypto;

-- En producción purchase_orders ya existe. Este CREATE IF NOT EXISTS solo reconstruye
-- su forma mínima en db-ci efímero; no crea una segunda generación.
create table if not exists public.purchase_orders(
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  project_id text,
  company_id text,
  folio text not null,
  tipo text not null default 'orden_compra',
  status text not null default 'borrador',
  proveedor_nombre text,
  proveedor_email text,
  proveedor_rfc text,
  fecha date,
  moneda text not null default 'MXN',
  subtotal numeric,
  iva numeric,
  total numeric,
  partidas jsonb not null default '[]'::jsonb,
  condiciones jsonb not null default '[]'::jsonb,
  data jsonb not null default '{}'::jsonb,
  created_by text,
  assigned_to text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_orders_user_id_folio_unique unique(user_id,folio)
);

alter table public.purchase_orders add column if not exists sociedad text;
alter table public.purchase_orders add column if not exists need_ref text;
alter table public.purchase_orders add column if not exists source_kind text not null default 'standalone';
alter table public.purchase_orders add column if not exists source_ref jsonb not null default '{}'::jsonb;

do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.purchase_orders'::regclass and conname='purchase_orders_sociedad_check') then
    alter table public.purchase_orders add constraint purchase_orders_sociedad_check check (sociedad is null or sociedad in ('BROKING','SATHRI'));
  end if;
end $$;

do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.purchase_orders'::regclass and conname='purchase_orders_source_kind_check') then
    alter table public.purchase_orders add constraint purchase_orders_source_kind_check check (source_kind in ('standalone','legacy_project_reference'));
  end if;
end $$;

alter table public.purchase_orders enable row level security;

do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='purchase_orders' and policyname='lp2027 admin lee purchase_orders') then
    create policy "lp2027 admin lee purchase_orders" on public.purchase_orders for select to authenticated using (public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='purchase_orders' and policyname='lp2027 admin inserta purchase_orders') then
    create policy "lp2027 admin inserta purchase_orders" on public.purchase_orders for insert to authenticated with check (public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='purchase_orders' and policyname='lp2027 admin actualiza purchase_orders') then
    create policy "lp2027 admin actualiza purchase_orders" on public.purchase_orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
end $$;

create table if not exists public.receipts(
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  sociedad text not null,
  origin_kind text not null,
  origin_project_id text,
  origin_oc_id text,
  standalone_purchase_order_id uuid,
  idempotency_key text not null,
  received_at timestamptz not null default now(),
  received_by text not null,
  location text not null,
  evidence_ref text,
  notes text,
  movement_kind text not null default 'receipt',
  corrects_receipt_id uuid,
  intercompany_incident boolean not null default false,
  incident text,
  created_at timestamptz not null default now(),
  constraint receipts_sociedad_check check (sociedad in ('BROKING','SATHRI')),
  constraint receipts_origin_kind_check check (origin_kind in ('project_oc','standalone_oc','without_oc')),
  constraint receipts_movement_kind_check check (movement_kind in ('receipt','correction','return')),
  constraint receipts_idempotency_unique unique(idempotency_key),
  constraint receipts_corrects_fkey foreign key(corrects_receipt_id) references public.receipts(id),
  constraint receipts_standalone_po_fkey foreign key(standalone_purchase_order_id) references public.purchase_orders(id)
);

create table if not exists public.receipt_lines(
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id),
  line_ref text,
  concept text not null,
  qty numeric not null,
  vin text,
  serial_number text,
  difference text,
  correspondence_status text not null default 'exact',
  pending_before numeric,
  incident boolean not null default false,
  created_at timestamptz not null default now(),
  constraint receipt_lines_qty_nonzero check(qty <> 0),
  constraint receipt_lines_correspondence_check check(correspondence_status in ('exact','unreliable','without_correspondence'))
);

create index if not exists idx_receipts_origin_project on public.receipts(origin_project_id);
create index if not exists idx_receipts_origin_oc on public.receipts(origin_oc_id);
create index if not exists idx_receipts_standalone_po on public.receipts(standalone_purchase_order_id);
create index if not exists idx_receipt_lines_receipt on public.receipt_lines(receipt_id);
create index if not exists idx_receipt_lines_line_ref on public.receipt_lines(line_ref);

-- Un VIN/serie no puede tener dos ingresos físicos activos.
-- Contramovimientos usan cantidad negativa y no compiten en este índice.
create unique index if not exists uq_receipt_lines_active_vin
on public.receipt_lines(lower(vin)) where nullif(trim(vin),'') is not null and qty > 0;
create unique index if not exists uq_receipt_lines_active_serial
on public.receipt_lines(lower(serial_number)) where nullif(trim(serial_number),'') is not null and qty > 0;

create or replace function public.lp2027_append_only()
returns trigger language plpgsql as $$
begin
  raise exception 'LP2027 append-only: UPDATE/DELETE no permitido';
end $$;

drop trigger if exists trg_receipts_append_only on public.receipts;
create trigger trg_receipts_append_only before update or delete on public.receipts
for each row execute function public.lp2027_append_only();

drop trigger if exists trg_receipt_lines_append_only on public.receipt_lines;
create trigger trg_receipt_lines_append_only before update or delete on public.receipt_lines
for each row execute function public.lp2027_append_only();

create or replace function public.lp2027_mark_receipt_incident()
returns trigger language plpgsql as $$
begin
  if new.pending_before is not null and abs(new.qty) > abs(new.pending_before) then
    new.incident := true;
    if new.difference is null then new.difference := 'recepcion mayor que lo pendiente'; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_receipt_line_incident on public.receipt_lines;
create trigger trg_receipt_line_incident before insert on public.receipt_lines
for each row execute function public.lp2027_mark_receipt_incident();

alter table public.receipts enable row level security;
alter table public.receipt_lines enable row level security;

do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='receipts' and policyname='lp2027 admin lee receipts') then
    create policy "lp2027 admin lee receipts" on public.receipts for select to authenticated using(public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='receipts' and policyname='lp2027 admin inserta receipts') then
    create policy "lp2027 admin inserta receipts" on public.receipts for insert to authenticated with check(public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='receipt_lines' and policyname='lp2027 admin lee receipt_lines') then
    create policy "lp2027 admin lee receipt_lines" on public.receipt_lines for select to authenticated
      using(exists(select 1 from public.receipts r where r.id=receipt_id and public.is_admin()));
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='receipt_lines' and policyname='lp2027 admin inserta receipt_lines') then
    create policy "lp2027 admin inserta receipt_lines" on public.receipt_lines for insert to authenticated with check(public.is_admin());
  end if;
end $$;
