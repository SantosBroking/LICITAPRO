-- LP-2027-DEV-003D
-- reconstruido de metadatos productivos el 2026-12-13 — no contiene datos.
-- SOLO BASELINE PARA CI EFÍMERO. NO ES UNA MIGRACIÓN PRODUCTIVA.
-- Conteos observados (solo COUNT): projects=35, user_profiles=3, inbox_items=9,
-- quote=1, quote_version=3, quote_version_calculation=3, quote_line=1, quote_section=1.
--
-- Los objetos marcados CI SHIM representan dependencias externas a las ocho tablas
-- solicitadas y existen únicamente para que esta línea base pueda aplicarse en
-- postgres:16 de GitHub Actions. No describen el DDL productivo completo de esas dependencias.

create extension if not exists pgcrypto;

-- ===== CI SHIM: roles/auth mínimos para simular request.jwt.claims =====
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; end $$;
do $$ begin if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$;
do $$ begin if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if; end $$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'
$$;
-- auth.uid() productivo devuelve uuid; el cast se mantiene fuera para tolerar claims vacíos en CI.
create or replace function public.lp_ci_auth_uid() returns uuid language sql stable as $$
  select case when nullif(current_setting('request.jwt.claims',true),'') is null then null
              else (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid end
$$;
create or replace function auth.uid() returns uuid language sql stable as $$ select public.lp_ci_auth_uid() $$;

-- ===== CI SHIM: dependencias FK externas al alcance de la línea base =====
create table if not exists public.issuing_company(id uuid primary key);
create table if not exists public.third_party(id uuid primary key, kind text);
create table if not exists public.third_party_address(third_party_id uuid not null,id uuid not null,primary key(third_party_id,id));
create table if not exists public.third_party_contact(third_party_id uuid not null,id uuid not null,primary key(third_party_id,id));
create table if not exists public.catalog_item(id uuid primary key,kind text not null,unique(id,kind));
create table if not exists public.catalog_item_variant(catalog_item_id uuid not null,id uuid not null,primary key(catalog_item_id,id));

-- ===== user_profiles =====
create table public.user_profiles(
  id uuid not null,
  email text not null,
  name text not null,
  role text default 'empleado'::text not null,
  active boolean default true not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint user_profiles_pkey primary key(id),
  constraint user_profiles_email_key unique(email),
  constraint user_profiles_id_fkey foreign key(id) references auth.users(id) on delete cascade,
  constraint user_profiles_role_check check(role = any(array['admin'::text,'empleado'::text]))
);
create index idx_user_profiles_active on public.user_profiles(active);

create or replace function public.set_user_profiles_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end;
$$;
create trigger trg_user_profiles_updated_at before update on public.user_profiles
for each row execute function public.set_user_profiles_updated_at();

create or replace function public.is_active_user()
returns boolean language sql stable security definer
set search_path to 'public','pg_catalog'
as $$ select exists(select 1 from public.user_profiles where id=auth.uid() and active=true) $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path to 'public','pg_catalog'
as $$ select exists(select 1 from public.user_profiles where id=auth.uid() and role='admin' and active=true) $$;

alter table public.user_profiles enable row level security;
create policy "activos ven directorio de activos" on public.user_profiles for select to authenticated
using ((active=true) and is_active_user());
create policy "usuario lee su propio perfil" on public.user_profiles for select to public
using (auth.uid()=id);

-- ===== projects =====
create table public.projects(
  id text not null,
  user_id text not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  constraint projects_pkey primary key(id)
);
alter table public.projects enable row level security;
create policy "solo admin lee projects" on public.projects for select to authenticated
using (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text);
create policy "solo admin inserta projects" on public.projects for insert to authenticated
with check (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text);
create policy "solo admin actualiza projects" on public.projects for update to authenticated
using (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text)
with check (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text);
create policy "solo admin borra projects" on public.projects for delete to authenticated
using (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text);

-- ===== inbox_items =====
create table public.inbox_items(
  id uuid default gen_random_uuid() not null,
  user_id text not null,
  project_id text,
  type text not null,
  status text default 'pendiente'::text not null,
  title text not null,
  message text,
  created_by text,
  assigned_to text,
  data jsonb default '{}'::jsonb,
  history jsonb default '[]'::jsonb,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  seen_by_admin_at timestamptz,
  seen_by_creator_at timestamptz,
  constraint inbox_items_pkey primary key(id)
);
create index idx_inbox_items_created_at on public.inbox_items(created_at desc);
create index idx_inbox_items_created_by on public.inbox_items(created_by);
create index idx_inbox_items_project_id on public.inbox_items(project_id);
create index idx_inbox_items_seen_by_admin_at on public.inbox_items(seen_by_admin_at);
create index idx_inbox_items_seen_by_creator_at on public.inbox_items(seen_by_creator_at);
create index idx_inbox_items_status on public.inbox_items(status);
create index idx_inbox_items_type on public.inbox_items(type);
create index idx_inbox_items_user_id on public.inbox_items(user_id);
alter table public.inbox_items enable row level security;
create policy "solo admin lee inbox_items" on public.inbox_items for select to authenticated
using (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text);
create policy "solo admin inserta inbox_items" on public.inbox_items for insert to authenticated
with check (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text);
create policy "solo admin actualiza inbox_items" on public.inbox_items for update to authenticated
using (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text)
with check (is_admin() and user_id='31daca2f-17ff-4ce1-83ca-99e2b31094b7'::text);

-- ===== quote engine v1 helpers reconstructed from productive metadata =====
create or replace function public.is_finite_numeric(p_value numeric)
returns boolean language sql immutable set search_path to 'pg_catalog','public'
as $$ select p_value is not null and p_value::text not in ('NaN','Infinity','-Infinity') $$;

create table public.quote(
  id uuid default gen_random_uuid() not null,
  folio text,
  issuing_company_id uuid,
  client_third_party_id uuid,
  client_contact_id uuid,
  client_address_id uuid,
  reference_label text,
  currency text not null,
  valid_until date,
  display_mode text not null,
  status text default 'DRAFT'::text not null,
  terms_text text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  created_by uuid,
  updated_by uuid,
  constraint quote_pkey primary key(id),
  constraint uq_quote_id_currency unique(id,currency),
  constraint ck_quote_address_implies_client check(client_address_id is null or client_third_party_id is not null),
  constraint ck_quote_contact_implies_client check(client_contact_id is null or client_third_party_id is not null),
  constraint ck_quote_currency check(currency ~ '^[A-Z]{3}$'::text),
  constraint ck_quote_display_mode check(display_mode = any(array['COMPONENT_PRICING','CONSOLIDATED_PRICING','MIXED_PRICING'])),
  constraint ck_quote_folio_implies_issuer check(folio is null or issuing_company_id is not null),
  constraint ck_quote_status check(status = any(array['DRAFT','ACTIVE','ARCHIVED','VOID'])),
  constraint fk_quote_client_address foreign key(client_third_party_id,client_address_id) references public.third_party_address(third_party_id,id),
  constraint fk_quote_client_contact foreign key(client_third_party_id,client_contact_id) references public.third_party_contact(third_party_id,id),
  constraint quote_client_third_party_id_fkey foreign key(client_third_party_id) references public.third_party(id),
  constraint quote_issuing_company_id_fkey foreign key(issuing_company_id) references public.issuing_company(id)
);
create unique index uq_quote_issuer_folio on public.quote(issuing_company_id,folio) where folio is not null;
alter table public.quote enable row level security;

create table public.quote_section(
  id uuid default gen_random_uuid() not null,
  quote_id uuid not null,
  label text not null,
  display_order integer not null,
  status text default 'ACTIVE'::text not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  created_by uuid,
  updated_by uuid,
  constraint quote_section_pkey primary key(id),
  constraint quote_section_quote_id_fkey foreign key(quote_id) references public.quote(id),
  constraint uq_quote_section_quote_id_id unique(quote_id,id),
  constraint ck_quote_section_status check(status = any(array['ACTIVE','ARCHIVED']))
);
create unique index uq_quote_section_active_order on public.quote_section(quote_id,display_order) where status='ACTIVE';
alter table public.quote_section enable row level security;

-- CI SHIM: pricing_group productivo está fuera del alcance solicitado.
create table if not exists public.pricing_group(
  id uuid primary key,
  quote_id uuid not null references public.quote(id),
  quote_total_role text,
  unique(quote_id,id)
);

create table public.quote_line(
  id uuid default gen_random_uuid() not null,
  quote_id uuid not null,
  quote_section_id uuid not null,
  pricing_group_id uuid,
  origin_kind text not null,
  catalog_item_id uuid,
  catalog_item_variant_id uuid,
  source_snapshot jsonb,
  commercial_description text not null,
  technical_description text,
  quantity numeric not null,
  unit_label text,
  line_status text not null,
  display_order integer not null,
  status text default 'ACTIVE'::text not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  created_by uuid,
  updated_by uuid,
  constraint quote_line_pkey primary key(id),
  constraint quote_line_quote_id_fkey foreign key(quote_id) references public.quote(id),
  constraint fk_quote_line_section foreign key(quote_id,quote_section_id) references public.quote_section(quote_id,id),
  constraint fk_quote_line_pricing_group foreign key(quote_id,pricing_group_id) references public.pricing_group(quote_id,id),
  constraint fk_quote_line_catalog_item_kind foreign key(catalog_item_id,origin_kind) references public.catalog_item(id,kind),
  constraint fk_quote_line_variant foreign key(catalog_item_id,catalog_item_variant_id) references public.catalog_item_variant(catalog_item_id,id),
  constraint ck_quote_line_group_required_for_priced_included check((line_status <> all(array['PRICED','INCLUDED'])) or pricing_group_id is not null),
  constraint ck_quote_line_kit_solution_snapshot check((origin_kind <> all(array['KIT','SOLUTION'])) or source_snapshot is not null),
  constraint ck_quote_line_line_status check(line_status = any(array['PRICED','INCLUDED','OPTIONAL','REFERENCE_NOT_INCLUDED'])),
  constraint ck_quote_line_origin_kind check(origin_kind = any(array['PRODUCT','SERVICE','KIT','SOLUTION','FREE_CONCEPT'])),
  constraint ck_quote_line_quantity_finite check(is_finite_numeric(quantity)),
  constraint ck_quote_line_status check(status = any(array['ACTIVE','ARCHIVED'])),
  constraint ck_quote_line_variant_requires_item check(catalog_item_variant_id is null or catalog_item_id is not null)
);
create unique index uq_pricing_group_single_anchor on public.quote_line(pricing_group_id)
  where status='ACTIVE' and line_status=any(array['PRICED','OPTIONAL','REFERENCE_NOT_INCLUDED']);
create unique index uq_quote_line_active_order on public.quote_line(quote_section_id,display_order) where status='ACTIVE';
alter table public.quote_line enable row level security;

create table public.quote_version(
  id uuid default gen_random_uuid() not null,
  quote_id uuid not null,
  version_number integer not null,
  commercial_snapshot_schema_version text not null,
  quote_header_snapshot jsonb not null,
  issuer_snapshot jsonb not null,
  client_snapshot jsonb not null,
  commercial_lines_snapshot jsonb not null,
  terms_snapshot jsonb,
  issued_at timestamptz not null,
  issued_by uuid,
  status text default 'ISSUED'::text not null,
  constraint quote_version_pkey primary key(id),
  constraint quote_version_quote_id_fkey foreign key(quote_id) references public.quote(id),
  constraint uq_quote_version_number unique(quote_id,version_number),
  constraint ck_quote_version_status check(status = any(array['ISSUED','SUPERSEDED','VOID']))
);
alter table public.quote_version enable row level security;

create table public.quote_version_calculation(
  quote_version_id uuid not null,
  engine_input jsonb not null,
  engine_output jsonb not null,
  internal_calculation_snapshot jsonb,
  engine_commit_sha text not null,
  engine_contract_version text not null,
  calculation_schema_version text not null,
  created_at timestamptz default now() not null,
  created_by uuid,
  constraint quote_version_calculation_pkey primary key(quote_version_id),
  constraint quote_version_calculation_quote_version_id_fkey foreign key(quote_version_id) references public.quote_version(id)
);
alter table public.quote_version_calculation enable row level security;

-- ===== funciones/triggers existentes del engine v1 =====
create or replace function public.fn_check_quote_client_role()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
declare v_kind text;
begin
  if new.client_third_party_id is null then return new; end if;
  select kind into v_kind from public.third_party where id=new.client_third_party_id;
  if v_kind is null then raise exception 'quote.client_third_party_id % not found',new.client_third_party_id; end if;
  if v_kind not in ('CLIENT','BOTH') then raise exception 'quote.client_third_party_id % must reference a third_party with kind CLIENT or BOTH, found %',new.client_third_party_id,v_kind; end if;
  return new;
end $$;

create or replace function public.fn_check_line_status_role_consistency()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
declare v_role text;
begin
  if new.pricing_group_id is null then return new; end if;
  select quote_total_role into v_role from public.pricing_group where id=new.pricing_group_id;
  if v_role is null then raise exception 'quote_line.pricing_group_id % not found',new.pricing_group_id; end if;
  if v_role='INCLUDED' and new.line_status not in ('PRICED','INCLUDED') then raise exception 'invalid line status';
  elsif v_role='OPTIONAL' and new.line_status not in ('OPTIONAL','INCLUDED') then raise exception 'invalid line status';
  elsif v_role='REFERENCE_ONLY' and new.line_status not in ('REFERENCE_NOT_INCLUDED','INCLUDED') then raise exception 'invalid line status';
  end if;
  return new;
end $$;

create or replace function public.fn_forbid_delete()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  raise exception 'ZERO DELETE: hard delete is not permitted on table %. Use status=ARCHIVED/VOID/MERGED instead.',tg_table_name;
end $$;

create or replace function public.fn_quote_version_content_and_status_guard()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if tg_op='INSERT' then
    if new.status is distinct from 'ISSUED' then raise exception 'quote_version must be INSERTed with status=ISSUED'; end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.quote_id is distinct from old.quote_id or
     new.version_number is distinct from old.version_number or
     new.commercial_snapshot_schema_version is distinct from old.commercial_snapshot_schema_version or
     new.quote_header_snapshot is distinct from old.quote_header_snapshot or
     new.issuer_snapshot is distinct from old.issuer_snapshot or
     new.client_snapshot is distinct from old.client_snapshot or
     new.commercial_lines_snapshot is distinct from old.commercial_lines_snapshot or
     new.terms_snapshot is distinct from old.terms_snapshot or
     new.issued_at is distinct from old.issued_at or new.issued_by is distinct from old.issued_by then
    raise exception 'quote_version content is immutable after INSERT; only status may change (id=%)',old.id;
  end if;
  if new.status is distinct from old.status and not (
    (old.status='ISSUED' and new.status in ('ISSUED','SUPERSEDED','VOID')) or
    (old.status='SUPERSEDED' and new.status in ('SUPERSEDED','VOID')) or
    (old.status='VOID' and new.status='VOID')
  ) then raise exception 'invalid quote_version status transition'; end if;
  return new;
end $$;

create or replace function public.fn_quote_version_calculation_forbid_update()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
begin raise exception 'quote_version_calculation is fully immutable after INSERT (quote_version_id=%)',old.quote_version_id; end $$;

create or replace function public.fn_quote_version_require_calculation()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if not exists(select 1 from public.quote_version_calculation where quote_version_id=new.id) then
    raise exception 'quote_version % committed without a matching quote_version_calculation row',new.id;
  end if;
  return new;
end $$;

create or replace function public.fn_next_quote_version_number(p_quote_id uuid)
returns integer language sql stable set search_path to 'pg_catalog','public'
as $$ select coalesce(max(version_number),0)+1 from public.quote_version where quote_id=p_quote_id $$;

create or replace function public.fn_supersede_previous_quote_versions(p_quote_id uuid,p_new_version_id uuid)
returns void language sql set search_path to 'pg_catalog','public'
as $$ update public.quote_version set status='SUPERSEDED' where quote_id=p_quote_id and status='ISSUED' and id<>p_new_version_id $$;

create trigger trg_quote_client_role before insert or update of client_third_party_id on public.quote
for each row execute function public.fn_check_quote_client_role();
create trigger trg_quote_forbid_delete before delete on public.quote
for each row execute function public.fn_forbid_delete();
create trigger trg_quote_section_forbid_delete before delete on public.quote_section
for each row execute function public.fn_forbid_delete();
create trigger trg_quote_line_forbid_delete before delete on public.quote_line
for each row execute function public.fn_forbid_delete();
create trigger trg_quote_line_status_role_consistency before insert or update of pricing_group_id,line_status on public.quote_line
for each row execute function public.fn_check_line_status_role_consistency();
create trigger trg_quote_version_content_and_status_guard before insert or update on public.quote_version
for each row execute function public.fn_quote_version_content_and_status_guard();
create trigger trg_quote_version_forbid_delete before delete on public.quote_version
for each row execute function public.fn_forbid_delete();
create constraint trigger trg_quote_version_require_calculation after insert on public.quote_version
deferrable initially deferred for each row execute function public.fn_quote_version_require_calculation();
create trigger trg_qvc_forbid_delete before delete on public.quote_version_calculation
for each row execute function public.fn_forbid_delete();
create trigger trg_qvc_immutable before update on public.quote_version_calculation
for each row execute function public.fn_quote_version_calculation_forbid_update();

-- No policies existed on quote, quote_section, quote_line, quote_version or quote_version_calculation
-- in productive metadata on 2026-12-13. RLS was enabled on all five tables.

-- Grants below are CI shims; productive grants were not part of the requested metadata capture.
grant usage on schema public,auth to anon,authenticated,service_role;
grant select on public.user_profiles to public,authenticated;
grant select,insert,update,delete on public.projects to authenticated;
grant select,insert,update on public.inbox_items to authenticated;
