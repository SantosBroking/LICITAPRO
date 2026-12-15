-- LP-2027-DEV-007
-- PROPUESTA — aplicación productiva no autorizada.
-- Expediente documental: vínculos N:M y requisitos append-only.
-- NO ejecutar remotamente sin autorización expresa.

create extension if not exists pgcrypto;

create table if not exists public.doc_links(
  id uuid primary key default gen_random_uuid(),
  source_kind text not null,
  source_ref text not null,
  subject_type text not null,
  subject_id text not null,
  sociedad text,
  estado text not null default 'vinculado',
  created_by text not null,
  created_at timestamptz not null default now(),
  motivo text,
  constraint doc_links_source_kind_check check(source_kind in ('storage','drive','legacy_base64','pdf_generado')),
  constraint doc_links_subject_type_check check(subject_type in ('project','vehicle','vin','oc','receipt','delivery','company','quote_version')),
  constraint doc_links_sociedad_check check(sociedad is null or sociedad in ('BROKING','SATHRI')),
  constraint doc_links_estado_check check(estado in ('vinculado','desvinculado'))
);

create table if not exists public.doc_requirements(
  row_id uuid primary key default gen_random_uuid(),
  requirement_id text not null,
  subject_type text not null,
  subject_id text not null,
  sociedad text,
  origin text not null,
  source_ref text,
  description text not null,
  etapa text not null,
  responsable text,
  estado text not null,
  vigencia_hasta date,
  document_ref text,
  changed_by text not null,
  changed_at timestamptz not null default now(),
  reason text,
  validated_by text,
  validated_at timestamptz,
  observation text,
  constraint doc_requirements_subject_type_check check(subject_type in ('project','company')),
  constraint doc_requirements_sociedad_check check(sociedad is null or sociedad in ('BROKING','SATHRI')),
  constraint doc_requirements_origin_check check(origin in ('document_health','bases','corporate_dossier')),
  constraint doc_requirements_estado_check check(estado in ('requerido','localizado','pendiente_revision','validado','vencido','faltante','no_aplicable')),
  constraint doc_requirements_validated_check check(estado <> 'validado' or (validated_by is not null and validated_at is not null)),
  constraint doc_requirements_expiry_check check(estado <> 'vencido' or vigencia_hasta is not null),
  constraint doc_requirements_na_check check(estado <> 'no_aplicable' or (changed_by is not null and nullif(trim(reason),'') is not null)),
  constraint doc_requirements_bases_ref_check check(origin <> 'bases' or nullif(trim(source_ref),'') is not null)
);

create index if not exists idx_doc_links_subject on public.doc_links(subject_type,subject_id,created_at);
create index if not exists idx_doc_links_source on public.doc_links(source_kind,source_ref,created_at);
create index if not exists idx_doc_requirements_subject on public.doc_requirements(subject_type,subject_id,changed_at);
create index if not exists idx_doc_requirements_requirement on public.doc_requirements(requirement_id,changed_at);

create or replace function public.lp2027_documents_append_only()
returns trigger language plpgsql as $$
begin
  raise exception 'LP2027 documents append-only: UPDATE/DELETE no permitido';
end $$;

drop trigger if exists trg_doc_links_append_only on public.doc_links;
create trigger trg_doc_links_append_only before update or delete on public.doc_links
for each row execute function public.lp2027_documents_append_only();

drop trigger if exists trg_doc_requirements_append_only on public.doc_requirements;
create trigger trg_doc_requirements_append_only before update or delete on public.doc_requirements
for each row execute function public.lp2027_documents_append_only();

alter table public.doc_links enable row level security;
alter table public.doc_requirements enable row level security;

do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='doc_links' and policyname='lp2027 autenticado lee doc_links') then
    create policy "lp2027 autenticado lee doc_links" on public.doc_links for select to authenticated using(public.is_active_user());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='doc_requirements' and policyname='lp2027 autenticado lee doc_requirements') then
    create policy "lp2027 autenticado lee doc_requirements" on public.doc_requirements for select to authenticated using(public.is_active_user());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='doc_links' and policyname='lp2027 admin inserta doc_links') then
    create policy "lp2027 admin inserta doc_links" on public.doc_links for insert to authenticated with check(public.is_admin());
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='doc_requirements' and policyname='lp2027 admin inserta doc_requirements') then
    create policy "lp2027 admin inserta doc_requirements" on public.doc_requirements for insert to authenticated with check(public.is_admin());
  end if;
end $$;
