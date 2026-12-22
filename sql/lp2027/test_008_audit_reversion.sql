-- Se preserva el histórico y se desactivan únicamente los triggers nuevos.
do $$ begin
 if not exists(select 1 from public.audit_log where id='historic-b2') then raise exception 'B2: histórico perdido';end if;
 if exists(select 1 from pg_trigger where tgname='lp_v2_audit_change' and tgenabled<>'D') then raise exception 'B2: trigger sigue activo';end if;
end $$;
