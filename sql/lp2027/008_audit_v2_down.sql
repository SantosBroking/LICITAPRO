-- Reversión: deshabilitar solo los triggers nuevos y neutralizar las políticas nuevas.
-- No borrar la bitácora ni ningún registro histórico.
begin;
do $$ declare t text; begin
 foreach t in array array['projects','vehicles','companies','config','project_financials','user_profiles','inbox_items'] loop
   if exists(select 1 from pg_trigger where tgname='lp_v2_audit_change' and tgrelid=to_regclass('public.'||t)) then
     execute format('alter table public.%I disable trigger lp_v2_audit_change',t);
   end if;
 end loop;
end $$;
alter policy lp_v2_audit_no_insert on public.audit_log with check(true);
alter policy lp_v2_audit_no_update on public.audit_log using(true) with check(true);
alter policy lp_v2_audit_no_delete on public.audit_log using(true);
alter policy lp_v2_audit_read_guard on public.audit_log using(true);
commit;
