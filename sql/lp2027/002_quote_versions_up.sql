-- LP-2027-DEV-003D
-- PROPUESTA — no aplicable sin decisión de Santiago.
-- 002: versiones congeladas sobre quote_version existente.
-- HTML NO se guarda en Postgres: solo referencia + SHA-256. Storage/Drive → DECISIÓN.

alter table public.quote_version add column if not exists origin text not null default 'engine_v1';
alter table public.quote_version add column if not exists quote_uid uuid;
alter table public.quote_version add column if not exists snapshot jsonb;
alter table public.quote_version add column if not exists integrity text;
alter table public.quote_version add column if not exists engine_ref text;
alter table public.quote_version add column if not exists frozen_by uuid;
alter table public.quote_version add column if not exists frozen_at timestamptz;
alter table public.quote_version add column if not exists based_on integer;
alter table public.quote_version add column if not exists pdf_html_ref text;
alter table public.quote_version add column if not exists pdf_html_sha256 text;

create unique index if not exists uq_lp_quote_version_uid_number
  on public.quote_version(quote_uid,version_number) where quote_uid is not null;
create index if not exists idx_lp_quote_version_uid on public.quote_version(quote_uid) where quote_uid is not null;
create index if not exists idx_lp_quote_version_frozen_at on public.quote_version(frozen_at desc) where frozen_at is not null;

do $$ begin
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_version_origin' and conrelid='public.quote_version'::regclass) then
    alter table public.quote_version add constraint ck_lp_quote_version_origin check(origin in ('engine_v1','lp2027'));
  end if;
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_version_required' and conrelid='public.quote_version'::regclass) then
    alter table public.quote_version add constraint ck_lp_quote_version_required check(
      origin<>'lp2027' or
      (quote_uid is not null and snapshot is not null and integrity is not null and engine_ref is not null and frozen_at is not null)
    );
  end if;
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_version_based_on' and conrelid='public.quote_version'::regclass) then
    alter table public.quote_version add constraint ck_lp_quote_version_based_on check(based_on is null or based_on < version_number);
  end if;
  if not exists(select 1 from pg_constraint where conname='ck_lp_quote_version_pdf_pair' and conrelid='public.quote_version'::regclass) then
    alter table public.quote_version add constraint ck_lp_quote_version_pdf_pair check(
      (pdf_html_ref is null and pdf_html_sha256 is null) or
      (pdf_html_ref is not null and pdf_html_sha256 ~ '^[0-9a-fA-F]{64}$')
    );
  end if;
  if not exists(select 1 from pg_constraint where conname='fk_lp_quote_version_uid' and conrelid='public.quote_version'::regclass) then
    alter table public.quote_version add constraint fk_lp_quote_version_uid foreign key(quote_uid) references public.quote(quote_uid);
  end if;
  if not exists(select 1 from pg_constraint where conname='fk_lp_quote_version_based_on' and conrelid='public.quote_version'::regclass) then
    alter table public.quote_version add constraint fk_lp_quote_version_based_on
      foreign key(quote_id,based_on) references public.quote_version(quote_id,version_number) deferrable initially deferred;
  end if;
end $$;

drop policy if exists "lp quote version admin select" on public.quote_version;
drop policy if exists "lp quote version admin insert" on public.quote_version;
create policy "lp quote version admin select" on public.quote_version for select to authenticated
  using(public.is_admin() and origin='lp2027');
create policy "lp quote version admin insert" on public.quote_version for insert to authenticated
  with check(public.is_admin() and origin='lp2027');

drop policy if exists "lp qvc admin select" on public.quote_version_calculation;
drop policy if exists "lp qvc admin insert" on public.quote_version_calculation;
create policy "lp qvc admin select" on public.quote_version_calculation for select to authenticated
  using(public.is_admin() and exists(
    select 1 from public.quote_version v where v.id=quote_version_id and v.origin='lp2027'
  ));
create policy "lp qvc admin insert" on public.quote_version_calculation for insert to authenticated
  with check(public.is_admin() and exists(
    select 1 from public.quote_version v where v.id=quote_version_id and v.origin='lp2027'
  ));

grant select,insert on public.quote_version to authenticated;
revoke update,delete on public.quote_version from authenticated;
grant select,insert on public.quote_version_calculation to authenticated;
revoke update,delete on public.quote_version_calculation from authenticated;

-- Sustituye el ZERO DELETE previo de quote_version por guard LP compatible:
-- engine_v1 sigue ZERO DELETE siempre; lp2027 solo permite DELETE con bandera explícita.
drop trigger if exists trg_quote_version_forbid_delete on public.quote_version;

create or replace function public.lp_quote_version_immutable_guard()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
declare maintenance boolean := coalesce(current_setting('app.lp2027_maintenance',true),'off')='on';
begin
  if tg_op='DELETE' then
    if old.origin='lp2027' and maintenance then return old; end if;
    raise exception 'ZERO DELETE: quote_version % is immutable; maintenance flag required only for lp2027 rollback',old.id;
  end if;
  if old.origin='lp2027' and not maintenance then
    raise exception 'LP-2027 immutable version: UPDATE rejected for quote_version %',old.id;
  end if;
  return new;
end $$;

drop trigger if exists trg_lp_quote_version_immutable on public.quote_version;
create trigger trg_lp_quote_version_immutable before update or delete on public.quote_version
for each row execute function public.lp_quote_version_immutable_guard();

create or replace function public.lp_freeze_quote_version(
  p_quote_uid uuid,
  p_snapshot jsonb,
  p_integrity text,
  p_engine_ref text,
  p_frozen_by uuid,
  p_frozen_at timestamptz,
  p_based_on integer default null,
  p_pdf_html_ref text default null,
  p_pdf_html_sha256 text default null
) returns table(version_id uuid, number integer)
language plpgsql
security invoker
set search_path to 'pg_catalog','public'
as $$
declare
  v_quote_id uuid;
  v_number integer;
  v_version_id uuid := gen_random_uuid();
begin
  if p_quote_uid is null or p_snapshot is null or p_integrity is null or p_engine_ref is null or p_frozen_at is null then
    raise exception 'LP-2027 freeze: payload incompleto';
  end if;
  if p_snapshot ? 'pdfClienteHtml' then
    raise exception 'LP-2027 freeze: pdfClienteHtml debe persistirse fuera de Postgres';
  end if;
  if (p_pdf_html_ref is null) <> (p_pdf_html_sha256 is null) then
    raise exception 'LP-2027 freeze: referencia PDF y hash deben viajar juntos';
  end if;

  select q.id into v_quote_id
  from public.quote q
  where q.quote_uid=p_quote_uid and q.origin='lp2027'
  for update;
  if v_quote_id is null then raise exception 'LP-2027 freeze: quote_uid no encontrado'; end if;

  select coalesce(max(v.version_number),0)+1 into v_number
  from public.quote_version v where v.quote_uid=p_quote_uid;

  insert into public.quote_version(
    id,quote_id,version_number,commercial_snapshot_schema_version,
    quote_header_snapshot,issuer_snapshot,client_snapshot,commercial_lines_snapshot,terms_snapshot,
    issued_at,issued_by,status,
    origin,quote_uid,snapshot,integrity,engine_ref,frozen_by,frozen_at,based_on,pdf_html_ref,pdf_html_sha256
  ) values (
    v_version_id,v_quote_id,v_number,'lp2027-v1',
    coalesce(p_snapshot->'cot','{}'::jsonb),
    coalesce(p_snapshot#>'{pdfContext,companyObj}','{}'::jsonb),
    '{}'::jsonb,
    jsonb_build_object(
      'partidas',coalesce(p_snapshot#>'{cot,partidas}','[]'::jsonb),
      'equipo',coalesce(p_snapshot#>'{cot,equipo}','[]'::jsonb),
      'servicios',coalesce(p_snapshot#>'{cot,servicios}','[]'::jsonb),
      'retornos',coalesce(p_snapshot#>'{cot,retornos}','[]'::jsonb),
      'fianzas',coalesce(p_snapshot#>'{cot,fianzas}','[]'::jsonb)
    ),
    p_snapshot#>'{cot,condicionesComerciales}',
    p_frozen_at,p_frozen_by,'ISSUED',
    'lp2027',p_quote_uid,p_snapshot,p_integrity,p_engine_ref,p_frozen_by,p_frozen_at,p_based_on,p_pdf_html_ref,p_pdf_html_sha256
  );

  insert into public.quote_version_calculation(
    quote_version_id,engine_input,engine_output,internal_calculation_snapshot,
    engine_commit_sha,engine_contract_version,calculation_schema_version,created_by
  ) values (
    v_version_id,
    coalesce(p_snapshot->'cot','{}'::jsonb),
    coalesce(p_snapshot->'calc','{}'::jsonb),
    p_snapshot->'commercialBreakdown',
    p_engine_ref,'lp2027','lp2027-v1',p_frozen_by
  );

  return query select v_version_id,v_number;
end $$;

revoke all on function public.lp_freeze_quote_version(uuid,jsonb,text,text,uuid,timestamptz,integer,text,text) from public,anon;
grant execute on function public.lp_freeze_quote_version(uuid,jsonb,text,text,uuid,timestamptz,integer,text,text) to authenticated,service_role;

comment on function public.lp_freeze_quote_version(uuid,jsonb,text,text,uuid,timestamptz,integer,text,text)
is 'LP-2027 propuesta: lock por quote_uid + max+1 atómico. No almacena HTML; solo ref/hash cuando exista decisión Storage/Drive.';
