begin;
alter table public.projects disable trigger lp_v2_status_guard;
commit;
