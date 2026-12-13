-- LP-2027-DEV-003D
-- PROPUESTA — reversión de 002.
revoke execute on function public.lp_freeze_quote_version(uuid,jsonb,text,text,uuid,text,integer,text,text) from authenticated,service_role;
drop function if exists public.lp_freeze_quote_version(uuid,jsonb,text,text,uuid,text,integer,text,text);
drop function if exists public.lp_canonical_jsonb(jsonb);

drop trigger if exists trg_lp_quote_version_immutable on public.quote_version;
drop function if exists public.lp_quote_version_immutable_guard();

-- restaura ZERO DELETE original del baseline engine_v1
drop trigger if exists trg_quote_version_forbid_delete on public.quote_version;
create trigger trg_quote_version_forbid_delete before delete on public.quote_version
for each row execute function public.fn_forbid_delete();

drop policy if exists "lp qvc admin select" on public.quote_version_calculation;
drop policy if exists "lp qvc admin insert" on public.quote_version_calculation;
drop policy if exists "lp quote version admin select" on public.quote_version;
drop policy if exists "lp quote version admin insert" on public.quote_version;
revoke select,insert,update,delete on public.quote_version from authenticated;
revoke select,insert,update,delete on public.quote_version_calculation from authenticated;

alter table public.quote_version drop constraint if exists fk_lp_quote_version_based_on;
alter table public.quote_version drop constraint if exists fk_lp_quote_version_uid;
alter table public.quote_version drop constraint if exists ck_lp_quote_version_pdf_pair;
alter table public.quote_version drop constraint if exists ck_lp_quote_version_based_on;
alter table public.quote_version drop constraint if exists ck_lp_quote_version_required;
alter table public.quote_version drop constraint if exists ck_lp_quote_version_origin;
drop index if exists public.idx_lp_quote_version_frozen_at;
drop index if exists public.idx_lp_quote_version_uid;
drop index if exists public.uq_lp_quote_version_uid_number;
alter table public.quote_version drop column if exists pdf_html_sha256;
alter table public.quote_version drop column if exists pdf_html_ref;
alter table public.quote_version drop column if exists based_on;
alter table public.quote_version drop column if exists frozen_at;
alter table public.quote_version drop column if exists frozen_by;
alter table public.quote_version drop column if exists engine_ref;
alter table public.quote_version drop column if exists integrity;
alter table public.quote_version drop column if exists snapshot;
alter table public.quote_version drop column if exists quote_uid;
alter table public.quote_version drop column if exists origin;
