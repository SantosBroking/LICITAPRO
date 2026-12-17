-- LP-2027-DEV-003D
-- PROPUESTA — reversión de 001.
drop policy if exists "lp quote admin select" on public.quote;
drop policy if exists "lp quote admin insert" on public.quote;
drop policy if exists "lp quote admin update" on public.quote;
revoke select,insert,update,delete on public.quote from authenticated;

drop policy if exists "lp_authorizers admin select" on public.lp_authorizers;
drop table if exists public.lp_authorizers;

alter table public.quote drop constraint if exists fk_lp_quote_linked_project;
alter table public.quote drop constraint if exists ck_lp_quote_required;
alter table public.quote drop constraint if exists ck_lp_quote_kind;
alter table public.quote drop constraint if exists ck_lp_quote_sociedad;
alter table public.quote drop constraint if exists ck_lp_quote_origin;
drop index if exists public.idx_lp_quote_linked_project;
drop index if exists public.idx_lp_quote_sociedad;
alter table public.quote drop constraint if exists uq_lp_quote_uid;
alter table public.quote drop column if exists history;
alter table public.quote drop column if exists linked_project_id;
alter table public.quote drop column if exists draft;
alter table public.quote drop column if exists client_notes;
alter table public.quote drop column if exists client_name;
alter table public.quote drop column if exists lp_kind;
alter table public.quote drop column if exists sociedad;
alter table public.quote drop column if exists quote_uid;
alter table public.quote drop column if exists origin;
