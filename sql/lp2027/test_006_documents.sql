-- LP-2027-DEV-007 — db-ci 006_documents
\set ON_ERROR_STOP on
begin;

insert into public.doc_links(source_kind,source_ref,subject_type,subject_id,sociedad,created_by,motivo)
values('storage','factura-demo','vin','VIN-1','BROKING','admin@demo','Factura vinculada');
insert into public.doc_links(source_kind,source_ref,subject_type,subject_id,sociedad,created_by,motivo)
values('storage','factura-demo','vin','VIN-2','BROKING','admin@demo','Mismo archivo, segundo VIN');

insert into public.doc_requirements(requirement_id,subject_type,subject_id,sociedad,origin,source_ref,description,etapa,estado,changed_by)
values('REQ-1','project','P1','BROKING','bases','p.12','Requisito demo','contratacion','localizado','admin@demo');

do $$ begin
 begin
  insert into public.doc_requirements(requirement_id,subject_type,subject_id,sociedad,origin,source_ref,description,etapa,estado,changed_by)
  values('REQ-V','project','P1','BROKING','bases','p.14','Sin responsable','contratacion','validado','admin@demo');
  raise exception 'validado sin responsable aceptado';
 exception when check_violation then null;
 end;
 begin
  insert into public.doc_requirements(requirement_id,subject_type,subject_id,sociedad,origin,source_ref,description,etapa,estado,changed_by)
  values('REQ-X','project','P1','BROKING','bases','p.15','Sin vigencia','contratacion','vencido','admin@demo');
  raise exception 'vencido sin vigencia aceptado';
 exception when check_violation then null;
 end;
 begin
  insert into public.doc_requirements(requirement_id,subject_type,subject_id,sociedad,origin,source_ref,description,etapa,estado,changed_by)
  values('REQ-N','project','P1','BROKING','bases','p.16','NA sin motivo','contratacion','no_aplicable','admin@demo');
  raise exception 'no_aplicable sin motivo aceptado';
 exception when check_violation then null;
 end;
end $$;

-- append-only
do $$ begin
 begin
  update public.doc_links set motivo='x';
  raise exception 'update doc_links accepted';
 exception when others then
  if sqlerrm not like 'LP2027 documents append-only:%' then raise; end if;
 end;
 begin
  delete from public.doc_requirements;
  raise exception 'delete doc_requirements accepted';
 exception when others then
  if sqlerrm not like 'LP2027 documents append-only:%' then raise; end if;
 end;
end $$;

rollback;
