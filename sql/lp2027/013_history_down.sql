begin;
do $$
declare t text;
begin
  foreach t in array array['projects','vehicles','companies','audit_log','inbox_items',
    'purchase_orders','quote','quote_version','quote_version_calculation','project_financials'] loop
    execute format('drop policy if exists lp_preserve_history on public.%I',t);
  end loop;
end $$;
drop index if exists public.projects_workspace_folio_unique_v2;
commit;
