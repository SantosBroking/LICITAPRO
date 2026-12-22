-- SOLO CI efímero; todas las escrituras de la prueba quedan dentro de una transacción.
begin;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('request.headers','{"x-lp-audit-actor":"00000000-0000-4000-8000-000000000081"}',true);
set local role service_role;
insert into public.projects(id,user_id,data) values('audit-project-b2','demo-workspace-b2','{"status":"prospecto","montoEstimado":100}');
update public.projects set data='{"status":"ganada","montoEstimado":200,"apiKey":"never-store-demo-secret","nested":{"token":"never-store-nested-token","authorization":"never-store-auth-header"}}' where id='audit-project-b2';
update public.projects set updated_at=clock_timestamp() where id='audit-project-b2';
reset role;
do $$ declare e jsonb; n integer; begin
 select count(*) into n from public.audit_log where data->>'entityId'='audit-project-b2';
 if n<>2 then raise exception 'B2: registros esperados 2, obtenidos %',n; end if;
 select data into e from public.audit_log where data->>'entityId'='audit-project-b2' and data->>'action'='actualización';
 if e->>'userId'<>'00000000-0000-4000-8000-000000000081' then raise exception 'B2: actor no registrado';end if;
 if not exists(select 1 from jsonb_array_elements(e->'changes') c where c->>'field'='data.status' and c->>'before'='prospecto' and c->>'after'='ganada') then raise exception 'B2: antes/después incorrecto';end if;
 if e::text like '%never-store-demo-secret%' or e::text like '%never-store-nested-token%' or e::text like '%never-store-auth-header%' then raise exception 'B2: secreto filtrado';end if;
end $$;
-- Un cliente autenticado no puede atribuir un cambio a un tercero.
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000082"}',true);
select set_config('request.headers','{"x-lp-audit-actor":"00000000-0000-4000-8000-000000000081"}',true);
-- Ejecutado como owner en el CI para simular trigger desde sesión autenticada sin depender del workspace shim de policies de projects.
update public.projects set data=data||'{"status":"contrato"}' where id='audit-project-b2';
do $$ begin
 if not exists(select 1 from public.audit_log where data->>'entityId'='audit-project-b2' and data->>'userId'='00000000-0000-4000-8000-000000000082') then raise exception 'B2: actor autenticado no prevalece';end if;
end $$;
set local role authenticated;
do $$ begin
 if exists(select 1 from public.audit_log) then raise exception 'B2: acceso directo al historial';end if;
 begin
   insert into public.audit_log(id,user_id,data) values('forged','demo-workspace-b2','{}');
   raise exception 'B2: se aceptó escritura falsa';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
