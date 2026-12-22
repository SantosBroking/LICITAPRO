begin;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('request.headers','{"x-lp-audit-actor":"00000000-0000-4000-8000-000000000081"}',true);
insert into public.projects(id,user_id,data) values('ci-b4-project','demo-workspace-b2','{"ordenesCompra":[{"id":"ci-oc","ocStateV2":"firma"}]}');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000081"}',true);
do $$ begin
 begin
 update public.projects set data='{"ordenesCompra":[{"id":"ci-oc","ocStateV2":"confirmada"}]}' where id='ci-b4-project';
 raise exception 'direct OC bypass';
 exception when insufficient_privilege then null;end;
 begin
 update public.projects set data='{"ordenesCompra":[]}' where id='ci-b4-project';
 raise exception 'OC erased';
 exception when check_violation then null;end;
end $$;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$ begin
 begin
 update public.projects set data='{"ordenesCompra":[{"id":"ci-oc","ocStateV2":"confirmada","signedDocumentV2":{"url":"firmas/ci-b4-project/ci-oc/a.pdf"}}]}' where id='ci-b4-project';
 raise exception 'missing signed file accepted';
 exception when check_violation then null;end;
end $$;
insert into storage.objects values('licitapro','firmas/ci-b4-project/ci-oc/a.pdf','{"mimetype":"application/pdf","size":100}');
update public.projects set data='{"ordenesCompra":[{"id":"ci-oc","ocStateV2":"confirmada","signedDocumentV2":{"url":"firmas/ci-b4-project/ci-oc/a.pdf"}}]}' where id='ci-b4-project';
set local role authenticated;
delete from storage.objects where name='firmas/ci-b4-project/ci-oc/a.pdf';
update storage.objects set metadata='{}' where name='firmas/ci-b4-project/ci-oc/a.pdf';
reset role;
do $$ begin
 if not exists(select 1 from storage.objects where name='firmas/ci-b4-project/ci-oc/a.pdf' and metadata->>'size'='100') then raise exception 'signed evidence lost';end if;
 if not exists(select 1 from public.projects where id='ci-b4-project' and data#>>'{ordenesCompra,0,ocStateV2}'='confirmada') then raise exception 'valid sign failed';end if;
end $$;
rollback;
