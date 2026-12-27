-- Solo después de conciliar duplicados y autorizar el despliegue.
-- RLS restrictiva adicional. Conserva políticas anteriores y permite archivar.
begin;
do $$
declare t text;
begin
  foreach t in array array['projects','vehicles','companies','audit_log','inbox_items',
    'purchase_orders','quote','quote_version','quote_version_calculation','project_financials'] loop
    if not exists(select 1 from pg_tables where schemaname='public' and tablename=t and rowsecurity) then
      raise exception 'Falta tabla con RLS activa %', t;
    end if;
    execute format('drop policy if exists lp_preserve_history on public.%I',t);
    execute format('create policy lp_preserve_history on public.%I as restrictive for delete to public using (false)',t);
  end loop;
end $$;
-- Una colisión detiene toda la operación. Nunca se renumera.
create unique index projects_workspace_folio_unique_v2
on public.projects (user_id, (btrim(data->>'folioProyecto')))
where nullif(btrim(data->>'folioProyecto'),'') is not null;
commit;
