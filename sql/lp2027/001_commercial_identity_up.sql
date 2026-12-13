-- LP-2027-DEV-003D
-- PROPUESTA — no aplicable sin decisión de Santiago.
-- 001: identidad/cotización independiente + registro de autorizadores.
-- Aditiva e idempotente. No ejecutar contra Supabase desde esta misión.

alter table public.quote add column if not exists origin text not null default 'engine_v1';
alter table public.quote add column if not exists quote_uid uuid;
alter table public.quote add column if not exists sociedad text;
alter table public.quote add column if not exists lp_kind text;
alter table public.quote add column if not exists client_name text;
alter table public.quote add column if not exists client_notes text;
alter table public.quote add column if not exists draft jsonb;
alter table public.quote add column if not exists linked_project_id text;
alter table public.quote add column if not exists history jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists(select 1 from pg_constraint where conname='uq_lp_quote_uid' and conrelid='public.quote'::regclass) then
    alter table public.quote add constraint uq_lp_quote_uid unique(quote_uid);
  end if;
end $$;
create index if not exists idx_lp_quote_sociedad on public.quote(sociedad) where sociedad is not null;
create index if not exists idx_lp_quote_linked_project on public.quote(linked_project_id) where linked_project_id is not null;

do $$ begin
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_origin' and conrelid='public.quote'::regclass) then
    alter table public.quote add constraint ck_lp_quote_origin check(origin in ('engine_v1','lp2027'));
  end if;
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_sociedad' and conrelid='public.quote'::regclass) then
    alter table public.quote add constraint ck_lp_quote_sociedad check(sociedad is null or sociedad in ('BROKING','SATHRI'));
  end if;
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_kind' and conrelid='public.quote'::regclass) then
    alter table public.quote add constraint ck_lp_quote_kind check(lp_kind is null or lp_kind in ('standalone','project'));
  end if;
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_required' and conrelid='public.quote'::regclass) then
    alter table public.quote add constraint ck_lp_quote_required check(
      origin<>'lp2027' or (sociedad is not null and lp_kind is not null and draft is not null)
    );
  end if;
  if not exists(select 1 from pg_constraint where conname='fk_lp_quote_linked_project' and conrelid='public.quote'::regclass) then
    alter table public.quote add constraint fk_lp_quote_linked_project foreign key(linked_project_id) references public.projects(id);
  end if;
end $$;

comment on column public.quote.origin is 'LP-2027: engine_v1 preserva filas históricas; lp2027 identifica persistencia comercial nueva.';
comment on column public.quote.quote_uid is 'Identidad estable asignada por cliente al primer congelamiento; NULL permitido antes de congelar; nunca deriva del folio.';
comment on column public.quote.draft is 'Borrador JSON legacy DF-005; sigue siendo autoridad editable.';
comment on column public.quote.linked_project_id is 'NULL para independiente; se llena al vincular sin crear proyecto.';

create table if not exists public.lp_authorizers(
  email text not null,
  facultad text not null,
  active boolean not null default true,
  granted_by uuid,
  granted_at timestamptz not null default now(),
  constraint lp_authorizers_pkey primary key(email,facultad),
  constraint ck_lp_authorizers_facultad check(facultad in ('participacion','validacion_financiera','aprobacion_oferta')),
  constraint fk_lp_authorizers_granted_by foreign key(granted_by) references auth.users(id)
);
create index if not exists idx_lp_authorizers_active on public.lp_authorizers(active,facultad);
alter table public.lp_authorizers enable row level security;

drop policy if exists "lp_authorizers admin select" on public.lp_authorizers;
create policy "lp_authorizers admin select" on public.lp_authorizers for select to authenticated using(public.is_admin());

-- Seguridad LP: admin-only y únicamente filas origin=lp2027. engine_v1 sigue sin exponerse.
drop policy if exists "lp quote admin select" on public.quote;
drop policy if exists "lp quote admin insert" on public.quote;
drop policy if exists "lp quote admin update" on public.quote;
create policy "lp quote admin select" on public.quote for select to authenticated
  using(public.is_admin() and origin='lp2027');
create policy "lp quote admin insert" on public.quote for insert to authenticated
  with check(public.is_admin() and origin='lp2027');
create policy "lp quote admin update" on public.quote for update to authenticated
  using(public.is_admin() and origin='lp2027')
  with check(public.is_admin() and origin='lp2027');

grant select,insert,update on public.quote to authenticated;
revoke delete on public.quote from authenticated;
revoke all on public.lp_authorizers from anon,authenticated;
grant select on public.lp_authorizers to authenticated;

-- No INSERT/UPDATE/DELETE desde la app para lp_authorizers.
-- → DECISIÓN: quién administra este registro en producción.
