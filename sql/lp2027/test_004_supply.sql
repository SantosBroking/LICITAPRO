-- LP-2027-DEV-005 — db-ci 004_supply
\set ON_ERROR_STOP on
begin;

-- purchase_orders reutilizada, OC sin proyecto, sociedad obligatoria en uso nuevo.
insert into public.purchase_orders(user_id,project_id,company_id,folio,sociedad,source_kind,partidas)
values('ws',null,'BROKING','OC-DEMO-1','BROKING','standalone','[]'::jsonb);

-- recepción normal
insert into public.receipts(user_id,sociedad,origin_kind,origin_oc_id,idempotency_key,received_by,location)
values('ws','BROKING','project_oc','OC-LEGACY','idem-1','admin@demo','Patio') returning id as rid \gset
insert into public.receipt_lines(receipt_id,line_ref,concept,qty,vin,pending_before)
values(:'rid','line-1','Vehiculo demo',1,'VIN-DEMO-004',1);

-- sobre-recepción se registra pero queda incidencia
insert into public.receipts(user_id,sociedad,origin_kind,origin_oc_id,idempotency_key,received_by,location)
values('ws','BROKING','project_oc','OC-LEGACY','idem-2','admin@demo','Patio') returning id as rid2 \gset
insert into public.receipt_lines(receipt_id,line_ref,concept,qty,pending_before)
values(:'rid2','line-2','Equipo demo',3,1);
do $$ begin
  if not exists(select 1 from public.receipt_lines where receipt_id=(select id from public.receipts where idempotency_key='idem-2') and incident=true) then
    raise exception 'expected over-receipt incident';
  end if;
end $$;

-- contramovimiento
insert into public.receipts(user_id,sociedad,origin_kind,origin_oc_id,idempotency_key,received_by,location,movement_kind,corrects_receipt_id)
values('ws','BROKING','project_oc','OC-LEGACY','idem-3','admin@demo','Patio','correction',(select id from public.receipts where idempotency_key='idem-1')) returning id as rid3 \gset
insert into public.receipt_lines(receipt_id,line_ref,concept,qty,vin,correspondence_status)
values((select id from public.receipts where idempotency_key='idem-3'),'line-1','Correccion vehiculo demo',-1,'VIN-DEMO-004','exact');

-- idempotencia duplicada debe fallar
do $$ begin
  begin
    insert into public.receipts(user_id,sociedad,origin_kind,idempotency_key,received_by,location)
    values('ws','BROKING','without_oc','idem-1','admin@demo','Patio');
    raise exception 'duplicate idempotency accepted';
  exception when unique_violation then null;
  end;
end $$;

-- VIN activo duplicado debe fallar
insert into public.receipts(user_id,sociedad,origin_kind,idempotency_key,received_by,location)
values('ws','BROKING','without_oc','idem-4','admin@demo','Patio') returning id as rid4 \gset
do $$ begin
  begin
    insert into public.receipt_lines(receipt_id,line_ref,concept,qty,vin)
    values((select id from public.receipts where idempotency_key='idem-4'),'line-x','Vehiculo duplicado',1,'VIN-DEMO-004');
    raise exception 'duplicate active VIN accepted';
  exception when unique_violation then null;
  end;
end $$;

-- UPDATE/DELETE bloqueados
do $$ begin
  begin update public.receipts set notes='x' where id=(select id from public.receipts where idempotency_key='idem-1'); raise exception 'update accepted'; exception when others then
    if sqlerrm not like 'LP2027 append-only:%' then raise; end if;
  end;
  begin delete from public.receipt_lines where receipt_id=(select id from public.receipts where idempotency_key='idem-1'); raise exception 'delete accepted'; exception when others then
    if sqlerrm not like 'LP2027 append-only:%' then raise; end if;
  end;
end $$;

-- sociedad inválida rechazada
do $$ begin
  begin
    insert into public.receipts(user_id,sociedad,origin_kind,idempotency_key,received_by,location)
    values('ws','OTRA','without_oc','idem-x','admin@demo','Patio');
    raise exception 'invalid society accepted';
  exception when check_violation then null;
  end;
end $$;

rollback;
