-- Disable only new guard and neutralize new restrictive policies; preserve all records.
begin;
alter table public.projects disable trigger lp_v2_oc_guard;
alter policy lp_v2_signed_pdf_no_delete on storage.objects using(true);
alter policy lp_v2_signed_pdf_no_update on storage.objects using(true) with check(true);
commit;
