\set ON_ERROR_STOP on
-- Datos 100% sintéticos para validar migraciones LP-2027.
insert into auth.users(id,email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','admin@test.local'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','employee@test.local')
on conflict do nothing;
insert into public.user_profiles(id,email,name,role,active) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','admin@test.local','Admin CI','admin',true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','employee@test.local','Employee CI','empleado',true)
on conflict(id) do update set role=excluded.role,active=true;

insert into public.lp_authorizers(email,facultad,active,granted_by)
values ('admin@test.local','participacion',true,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
on conflict do nothing;

insert into public.quote(
 id,currency,display_mode,status,created_by,origin,quote_uid,sociedad,lp_kind,client_name,draft,history
) values (
 '10000000-0000-4000-8000-000000000001','MXN','COMPONENT_PRICING','DRAFT',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','lp2027','11111111-1111-4111-8111-111111111111',
 'BROKING','standalone','Cliente CI','{"folio":"COT-CI"}'::jsonb,'[]'::jsonb
) on conflict(id) do nothing;

-- CHECK sociedad
DO $$ begin
  begin
    insert into public.quote(id,currency,display_mode,status,origin,quote_uid,sociedad,lp_kind,draft)
    values ('10000000-0000-4000-8000-000000000099','MXN','COMPONENT_PRICING','DRAFT','lp2027',
      '99999999-9999-4999-8999-999999999999','OTRA','standalone','{}');
    raise exception 'expected sociedad check failure';
  exception when check_violation then null;
  end;
end $$;

-- Dos versiones secuenciales; número e integridad se fijan dentro de la misma transacción.
select * from public.lp_freeze_quote_version(
 '11111111-1111-4111-8111-111111111111',
 '{"cot":{"folio":"COT-CI","partidas":[]},"calc":{"ventaTotal":100}}',
 null,'calc.js@test',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2027-01-01T00:00:00Z',null,null,null
);
select * from public.lp_freeze_quote_version(
 '11111111-1111-4111-8111-111111111111',
 '{"cot":{"folio":"COT-CI","partidas":[]},"calc":{"ventaTotal":101}}',
 null,'calc.js@test',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2027-01-02T00:00:00Z',1,null,null
);

DO $$ declare nums int[]; begin
 select array_agg(version_number order by version_number) into nums
 from public.quote_version where quote_uid='11111111-1111-4111-8111-111111111111';
 if nums <> array[1,2] then raise exception 'expected versions 1,2 got %',nums; end if;
end $$;

DO $$ declare got text; begin
 select integrity into got from public.quote_version
 where quote_uid='11111111-1111-4111-8111-111111111111' and version_number=1;
 if got <> '1ac3c3805c620bab54ce6853c799d2fc30d24df0eff8e387049b708c62c7e204'
 then raise exception 'canonical integrity mismatch: %',got; end if;
end $$;

-- El HTML nunca entra al snapshot.
DO $$ begin
  begin
    perform * from public.lp_freeze_quote_version(
      '11111111-1111-4111-8111-111111111111',
      '{"pdfClienteHtml":"<html>x</html>","cot":{},"calc":{}}',
      null,'calc.js@test',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2027-01-03T00:00:00Z',2,null,null
    );
    raise exception 'expected pdf html rejection';
  exception when others then
    if position('pdfClienteHtml' in sqlerrm)=0 then raise; end if;
  end;
end $$;

-- UPDATE/DELETE LP rechazados incluso con service_role.
set role service_role;
DO $$ begin
  begin
    update public.quote_version set status='VOID'
    where quote_uid='11111111-1111-4111-8111-111111111111' and version_number=1;
    raise exception 'expected immutable update failure';
  exception when others then
    if position('immutable' in sqlerrm)=0 then raise; end if;
  end;
  begin
    delete from public.quote_version
    where quote_uid='11111111-1111-4111-8111-111111111111' and version_number=1;
    raise exception 'expected delete failure';
  exception when others then
    if position('ZERO DELETE' in sqlerrm)=0 then raise; end if;
  end;
end $$;
reset role;

-- Unicidad DF-001.
insert into public.inbox_items(user_id,project_id,type,title,assigned_to,data)
values ('31daca2f-17ff-4ce1-83ca-99e2b31094b7','p-ci','aprobar_oferta','A','admin@test.local',
 '{"quoteUid":"11111111-1111-4111-8111-111111111111","versionNumber":"2"}');
DO $$ begin
  begin
    insert into public.inbox_items(user_id,project_id,type,title,assigned_to,data)
    values ('31daca2f-17ff-4ce1-83ca-99e2b31094b7','p-ci','aprobar_oferta','B','admin@test.local',
     '{"quoteUid":"11111111-1111-4111-8111-111111111111","versionNumber":"2"}');
    raise exception 'expected df001 unique failure';
  exception when unique_violation then null;
  end;
end $$;

-- Ítem final protegido pero seen timestamps permitidos.
update public.inbox_items set status='aprobado'
where project_id='p-ci' and type='aprobar_oferta';
update public.inbox_items set seen_by_admin_at=now()
where project_id='p-ci' and type='aprobar_oferta';
DO $$ begin
  begin
    update public.inbox_items set data=data||'{"tamper":true}'::jsonb
    where project_id='p-ci' and type='aprobar_oferta';
    raise exception 'expected terminal immutability failure';
  exception when others then
    if position('immutable' in sqlerrm)=0 then raise; end if;
  end;
end $$;

-- Empleado: no lee ni escribe LP commercial.
set role authenticated;
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}',false);
DO $$ declare n int; begin
 select count(*) into n from public.quote where origin='lp2027';
 if n<>0 then raise exception 'employee read quote rows: %',n; end if;
 select count(*) into n from public.quote_version where origin='lp2027';
 if n<>0 then raise exception 'employee read version rows: %',n; end if;
 select count(*) into n from public.lp_authorizers;
 if n<>0 then raise exception 'employee read authorizers: %',n; end if;
 begin
   insert into public.quote(currency,display_mode,status,origin,quote_uid,sociedad,lp_kind,draft)
   values('MXN','COMPONENT_PRICING','DRAFT','lp2027','22222222-2222-4222-8222-222222222222','BROKING','standalone','{}');
   raise exception 'expected employee write rejection';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
