-- CI ephemeral; no real data.
begin;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('request.headers','{"x-lp-audit-actor":"00000000-0000-4000-8000-000000000081"}',true);
insert into public.projects(id,user_id,data) values('ci-b5-project','demo-workspace-b2','{"status":"prospecto"}');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000081"}',true);
do $$ begin
 begin
  update public.projects set data='{"status":"ganada"}' where id='ci-b5-project';
  raise exception 'B5 direct status mutation accepted';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$ declare target text; p jsonb; h jsonb; e jsonb; actor constant text:='00000000-0000-4000-8000-000000000081'; at_time constant text:='2026-12-22T12:00:00Z'; begin
 foreach target in array array['analisis','preparacion','aclaraciones','presentada','evaluacion','ganada','contrato','entrega','facturado','cobrado','cerrado'] loop
  select data into p from public.projects where id='ci-b5-project';
  h:=coalesce(p->'statusHistory','[]'::jsonb);
  e:=jsonb_build_object('de',p->>'status','a',target,'actorId',actor,'por','Demo','motivo','CI test','fecha',at_time,'confirmed',true);
  if target='cerrado' then
   begin
    update public.projects set data=p||jsonb_build_object('status',target,'statusHistory',h||jsonb_build_array(e)) where id='ci-b5-project';
    raise exception 'B5 close without confirmations accepted';
   exception when check_violation then null;end;
   e:=e||jsonb_build_object('closure',jsonb_build_object('operation',jsonb_build_object('confirmed',true,'actorId',actor,'at',at_time),'finance',jsonb_build_object('confirmed',true,'actorId',actor,'at',at_time)));
  end if;
  update public.projects set data=p||jsonb_build_object('status',target,'statusHistory',h||jsonb_build_array(e)) where id='ci-b5-project';
 end loop;
 begin
  update public.projects set data=data-'statusHistory' where id='ci-b5-project';
  raise exception 'B5 history overwritten';
 exception when check_violation then null;end;
 if (select jsonb_array_length(data->'statusHistory') from public.projects where id='ci-b5-project')<>11 then raise exception 'B5 history incorrect';end if;
 if (select count(*) from public.audit_log where data->>'entityId'='ci-b5-project' and data->>'action'='actualización')<>11 then raise exception 'B5 audit incomplete';end if;
end $$;
rollback;
