-- LP-2027-DEV-003D — SOLO LECTURA.
-- PROPUESTA — backfill_dry_run.sql NO modifica datos.
-- Reporta variantes legacy para decidir un backfill futuro; DF-005 mantiene JSON como autoridad del borrador.

select 'projects_total' as metric,count(*)::bigint as value from public.projects
union all
select 'cotizacion_object',count(*) from public.projects where jsonb_typeof(data->'cotizacion')='object'
union all
select 'cotizacion_with_quoteUid',count(*) from public.projects
 where nullif(data#>>'{cotizacion,quoteUid}','') is not null
union all
select 'cotizacion_without_quoteUid_with_folio',count(*) from public.projects
 where jsonb_typeof(data->'cotizacion')='object'
   and nullif(data#>>'{cotizacion,quoteUid}','') is null
   and nullif(data#>>'{cotizacion,folio}','') is not null
union all
select 'cotizacion_without_quoteUid_with_active_partida',count(*) from public.projects p
 where jsonb_typeof(p.data#>'{cotizacion,partidas}')='array'
   and nullif(p.data#>>'{cotizacion,quoteUid}','') is null
   and exists(
     select 1 from jsonb_array_elements(p.data#>'{cotizacion,partidas}') x
     where coalesce((x->>'activo')::boolean,false)=true and coalesce((x->>'cantidad')::numeric,0)>0
   )
union all
select 'quote_engine_v1_rows',count(*) from public.quote where origin='engine_v1'
union all
select 'quote_version_engine_v1_rows',count(*) from public.quote_version where origin='engine_v1';
