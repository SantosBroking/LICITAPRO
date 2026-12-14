-- LP-2027-DEV-006
-- PROPUESTA — aplicación productiva no autorizada.
-- Inventario: artículos por cantidad, libro append-only y reservas/asignaciones.
-- NO ejecutar remotamente sin autorización expresa.

create extension if not exists pgcrypto;

create table if not exists public.stock_items(
  id uuid primary key default gen_random_uuid(),
  catalog_id text not null,
  description text not null,
  unit text not null,
  sociedad text not null,
  created_at timestamptz not null default now(),
  constraint stock_items_sociedad_check check(sociedad in ('BROKING','SATHRI')),
  constraint stock_items_catalog_sociedad_unique unique(catalog_id,sociedad)
);

create table if not exists public.inventory_movements(
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  sociedad text not null,
  vehicle_id text,
  vin text,
  stock_item_id uuid references public.stock_items(id),
  qty numeric,
  origin_ref text,
  destination_ref text,
  origin_sociedad text,
  destination_sociedad text,
  occurred_at timestamptz not null default now(),
  actor text not null,
  project_id text,
  reason text not null,
  reference_kind text,
  reference_id text,
  reverses_movement_id uuid references public.inventory_movements(id),
  evidence_ref text,
  requires_intercompany boolean not null default false,
  created_at timestamptz not null default now(),
  constraint inventory_movements_kind_check check(kind in ('fisico','comercial','propiedad')),
  constraint inventory_movements_sociedad_check check(sociedad in ('BROKING','SATHRI')),
  constraint inventory_movements_origin_sociedad_check check(origin_sociedad is null or origin_sociedad in ('BROKING','SATHRI')),
  constraint inventory_movements_destination_sociedad_check check(destination_sociedad is null or destination_sociedad in ('BROKING','SATHRI')),
  constraint inventory_movements_subject_check check(
    ((vehicle_id is not null or vin is not null) and stock_item_id is null and qty is null)
    or ((vehicle_id is null and vin is null) and stock_item_id is not null and qty is not null and qty <> 0)
  ),
  constraint inventory_property_evidence_check check(kind <> 'propiedad' or evidence_ref is not null)
);

create table if not exists public.reservations(
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  status text not null default 'activa',
  sociedad text not null,
  vehicle_id text,
  vin text,
  stock_item_id uuid references public.stock_items(id),
  qty numeric,
  project_id text not null,
  reason text,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  replaced_by_id uuid references public.reservations(id),
  constraint reservations_kind_check check(kind in ('reserva','asignacion')),
  constraint reservations_status_check check(status in ('activa','liberada','sustituida')),
  constraint reservations_sociedad_check check(sociedad in ('BROKING','SATHRI')),
  constraint reservations_subject_check check(
    ((vehicle_id is not null or vin is not null) and stock_item_id is null and qty is null)
    or ((vehicle_id is null and vin is null) and stock_item_id is not null and qty is not null and qty > 0)
  )
);

create unique index if not exists uq_reservation_active_vehicle_id
on public.reservations(vehicle_id) where status='activa' and vehicle_id is not null;
create unique index if not exists uq_reservation_active_vin
on public.reservations(lower(vin)) where status='activa' and nullif(trim(vin),'') is not null;
create index if not exists idx_inventory_movements_stock on public.inventory_movements(stock_item_id,occurred_at);
create index if not exists idx_inventory_movements_vehicle on public.inventory_movements(vehicle_id,occurred_at);
create index if not exists idx_inventory_movements_project on public.inventory_movements(project_id,occurred_at);
create index if not exists idx_reservations_project on public.reservations(project_id,status);

create or replace function public.lp2027_inventory_append_only()
returns trigger language plpgsql as $$
begin
  raise exception 'LP2027 inventory append-only: UPDATE/DELETE no permitido';
end $$;

drop trigger if exists trg_inventory_movements_append_only on public.inventory_movements;
create trigger trg_inventory_movements_append_only before update or delete on public.inventory_movements
for each row execute function public.lp2027_inventory_append_only();

create or replace function public.lp2027_inventory_validate_movement()
returns trigger language plpgsql as $$
declare current_qty numeric;
begin
  if new.origin_sociedad is not null and new.destination_sociedad is not null
     and new.origin_sociedad <> new.destination_sociedad then
    new.requires_intercompany := true;
  end if;
  if new.stock_item_id is not null then
    perform pg_advisory_xact_lock(hashtext(new.stock_item_id::text));
    select coalesce(sum(qty),0) into current_qty from public.inventory_movements
      where stock_item_id=new.stock_item_id;
    if current_qty + new.qty < 0 then
      raise exception 'LP2027 inventario negativo no permitido';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_inventory_validate_movement on public.inventory_movements;
create trigger trg_inventory_validate_movement before insert on public.inventory_movements
for each row execute function public.lp2027_inventory_validate_movement();

create or replace function public.lp2027_reservation_guard()
returns trigger language plpgsql as $$
declare available_qty numeric; committed_qty numeric;
begin
  if new.status <> 'activa' then return new; end if;
  if new.vehicle_id is not null then
    perform pg_advisory_xact_lock(hashtext('vehicle:'||new.vehicle_id));
  elsif new.vin is not null then
    perform pg_advisory_xact_lock(hashtext('vin:'||lower(new.vin)));
  elsif new.stock_item_id is not null then
    perform pg_advisory_xact_lock(hashtext('stock:'||new.stock_item_id::text));
    select coalesce(sum(qty),0) into available_qty from public.inventory_movements where stock_item_id=new.stock_item_id;
    select coalesce(sum(qty),0) into committed_qty from public.reservations
      where stock_item_id=new.stock_item_id and status='activa' and id is distinct from new.id;
    if committed_qty + new.qty > available_qty then
      raise exception 'LP2027 compromiso excede existencias disponibles';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_reservation_guard on public.reservations;
create trigger trg_reservation_guard before insert or update on public.reservations
for each row execute function public.lp2027_reservation_guard();

create or replace view public.stock_balances with (security_invoker=true) as
select s.id as stock_item_id,s.catalog_id,s.description,s.unit,s.sociedad,
       coalesce(sum(m.qty),0) as on_hand,
       coalesce((select sum(r.qty) from public.reservations r where r.stock_item_id=s.id and r.status='activa'),0) as committed,
       coalesce(sum(m.qty),0)-coalesce((select sum(r.qty) from public.reservations r where r.stock_item_id=s.id and r.status='activa'),0) as available
from public.stock_items s left join public.inventory_movements m on m.stock_item_id=s.id
group by s.id,s.catalog_id,s.description,s.unit,s.sociedad;

alter table public.stock_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.reservations enable row level security;

do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='stock_items' and policyname='lp2027 autenticado lee stock_items') then
    create policy "lp2027 autenticado lee stock_items" on public.stock_items for select to authenticated using(public.is_active_user());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='inventory_movements' and policyname='lp2027 autenticado lee inventory_movements') then
    create policy "lp2027 autenticado lee inventory_movements" on public.inventory_movements for select to authenticated using(public.is_active_user());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='reservations' and policyname='lp2027 autenticado lee reservations') then
    create policy "lp2027 autenticado lee reservations" on public.reservations for select to authenticated using(public.is_active_user());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='stock_items' and policyname='lp2027 admin inserta stock_items') then
    create policy "lp2027 admin inserta stock_items" on public.stock_items for insert to authenticated with check(public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='inventory_movements' and policyname='lp2027 admin inserta inventory_movements') then
    create policy "lp2027 admin inserta inventory_movements" on public.inventory_movements for insert to authenticated with check(public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='reservations' and policyname='lp2027 admin inserta reservations') then
    create policy "lp2027 admin inserta reservations" on public.reservations for insert to authenticated with check(public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='reservations' and policyname='lp2027 admin actualiza reservations') then
    create policy "lp2027 admin actualiza reservations" on public.reservations for update to authenticated using(public.is_admin()) with check(public.is_admin());
  end if;
end $$;
