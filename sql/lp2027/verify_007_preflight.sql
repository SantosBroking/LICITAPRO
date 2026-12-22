-- LP-2027-QA-04A / R-01 — GATE 007 (verificación de SOLO LECTURA).
-- Ejecutar contra la base destino DESPUÉS de aplicar 007_economics_permissions_up.sql
-- y ANTES de desplegar cualquier código que consulte economics_read/economics_write.
-- No escribe, no altera, no borra. Termina con error si el gate no se cumple
-- (usar psql -v ON_ERROR_STOP=1).
do $$
declare c record; n int := 0;
begin
  for c in
    select column_name, data_type, is_nullable
      from information_schema.columns
     where table_schema='public' and table_name='user_profiles'
       and column_name in ('economics_read','economics_write')
  loop
    if c.data_type <> 'boolean' then raise exception 'GATE 007: % no es boolean (%)', c.column_name, c.data_type; end if;
    if c.is_nullable <> 'YES' then raise exception 'GATE 007: % debe ser nullable (NULL = comportamiento por rol)', c.column_name; end if;
    n := n + 1;
  end loop;
  if n <> 2 then raise exception 'GATE 007 NO CUMPLIDO: faltan columnas economics_read/economics_write en public.user_profiles (encontradas: %). NO desplegar.', n; end if;
end $$;
-- Lectura efectiva de ambas columnas (misma forma que usan las consultas de la app).
select count(*) as user_profiles_legibles, count(economics_read) as con_override_lectura, count(economics_write) as con_override_escritura
  from public.user_profiles;
select 'GATE 007 CUMPLIDO: columnas presentes, boolean, nullable y legibles' as resultado;
