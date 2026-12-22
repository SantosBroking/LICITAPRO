begin;
do $$begin
 if has_table_privilege('authenticated','public.directory_reminders_v2','SELECT') or has_table_privilege('anon','public.directory_reminders_v2','SELECT') then raise exception 'Private reminder exposed';end if;
 if not has_table_privilege('service_role','public.directory_reminders_v2','SELECT') then raise exception 'Service cannot read';end if;
 if not (select relrowsecurity from pg_class where oid='public.directory_reminders_v2'::regclass) then raise exception 'RLS disabled';end if;
end$$;
rollback;