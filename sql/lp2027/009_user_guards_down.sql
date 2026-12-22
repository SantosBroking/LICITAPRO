-- Reversal preserves all users and requests; no records deleted.
begin;
alter table public.user_profiles disable trigger lp_v2_profile_lock;
alter table public.user_profiles disable trigger lp_v2_profile_rank;
alter table public.user_profiles disable trigger lp_v2_profile_last_admin;
alter policy lp_v2_exclusive_inbox_insert on public.inbox_items with check(true);
alter policy lp_v2_exclusive_inbox_update on public.inbox_items using(true) with check(true);
alter policy lp_v2_exclusive_inbox_delete on public.inbox_items using(true);
alter policy lp_v2_economics_direct_read on public.projects using(true);
alter policy lp_v2_economics_direct_update on public.projects using(true) with check(true);
alter policy lp_v2_economics_direct_insert on public.projects with check(true);
commit;
