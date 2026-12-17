-- LP-2027-DEV-006 — db-ci 005_inventory
\set ON_ERROR_STOP on
begin;

insert into public.stock_items(catalog_id,description,unit,sociedad)
values('CAT-DEMO-1','Producto demo','pieza','BROKING') returning id as stock_id \gset

insert into public.inventory_movements(kind,sociedad,stock_item_id,qty,destination_ref,actor,reason,reference_kind,reference_id)
values('fisico','BROKING',:'stock_id',5,'Patio','admin@demo','Recepción demo','receipt','R-DEMO');

-- existencia negativa rechazada
do $$ begin
  begin
    insert into public.inventory_movements(kind,sociedad,stock_item_id,qty,origin_ref,actor,reason)
    values('fisico','BROKING',(select id from public.stock_items where catalog_id='CAT-DEMO-1'),-6,'Patio','admin@demo','Salida excesiva');
    raise exception 'negative inventory accepted';
  exception when others then
    if sqlerrm not like 'LP2027 inventario negativo%' then raise; end if;
  end;
end $$;

-- reserva por cantidad no puede exceder disponible
insert into public.reservations(kind,status,sociedad,stock_item_id,qty,project_id,created_by)
values('reserva','activa','BROKING',:'stock_id',3,'P1','admin@demo');
do $$ begin
  begin
    insert into public.reservations(kind,status,sociedad,stock_item_id,qty,project_id,created_by)
    values('reserva','activa','BROKING',(select id from public.stock_items where catalog_id='CAT-DEMO-1'),3,'P2','admin@demo');
    raise exception 'overcommit accepted';
  exception when others then
    if sqlerrm not like 'LP2027 compromiso excede%' then raise; end if;
  end;
end $$;

-- unidad individualizada: un compromiso activo
insert into public.reservations(kind,status,sociedad,vehicle_id,project_id,created_by)
values('asignacion','activa','BROKING','VEH-DEMO-1','P1','admin@demo');
do $$ begin
  begin
    insert into public.reservations(kind,status,sociedad,vehicle_id,project_id,created_by)
    values('asignacion','activa','BROKING','VEH-DEMO-1','P2','admin@demo');
    raise exception 'double assignment accepted';
  exception when unique_violation then null;
  end;
end $$;

-- intercompañía solo marca
insert into public.inventory_movements(kind,sociedad,vehicle_id,origin_sociedad,destination_sociedad,actor,reason,project_id)
values('comercial','BROKING','VEH-DEMO-X','BROKING','SATHRI','admin@demo','Asignación intercompañía','P-SATHRI');
do $$ begin
 if not exists(select 1 from public.inventory_movements where vehicle_id='VEH-DEMO-X' and requires_intercompany) then
   raise exception 'intercompany marker missing';
 end if;
end $$;

-- movimientos append-only
do $$ begin
 begin
   update public.inventory_movements set reason='x' where vehicle_id='VEH-DEMO-X';
   raise exception 'movement update accepted';
 exception when others then
   if sqlerrm not like 'LP2027 inventory append-only:%' then raise; end if;
 end;
 begin
   delete from public.inventory_movements where vehicle_id='VEH-DEMO-X';
   raise exception 'movement delete accepted';
 exception when others then
   if sqlerrm not like 'LP2027 inventory append-only:%' then raise; end if;
 end;
end $$;

-- movimiento de propiedad exige evidencia
do $$ begin
 begin
   insert into public.inventory_movements(kind,sociedad,vehicle_id,actor,reason)
   values('propiedad','BROKING','VEH-PROP','admin@demo','Cambio manual');
   raise exception 'property movement without evidence accepted';
 exception when check_violation then null;
 end;
end $$;

rollback;
