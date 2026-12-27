-- The DBA supplies the private server role using psql -v app_role=...
-- Never grant this role to anon, authenticated, a browser or a human actor.
begin;
grant usage on schema lp_execution to :"app_role";
grant select on all tables in schema lp_execution to :"app_role";
grant update(state,revision) on lp_execution.books to :"app_role";
grant insert on lp_execution.changes,lp_execution.originals,lp_execution.identities to :"app_role";
select format('drop policy if exists lp_private_service on lp_execution.%I; create policy lp_private_service on lp_execution.%I to %I using(true) with check(true)',tablename,tablename,:'app_role')
 from pg_tables where schemaname='lp_execution' and tablename in ('books','members','changes','originals','identities')
\gexec
commit;
