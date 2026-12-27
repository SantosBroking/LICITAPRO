begin;
insert into public.projects(id,user_id,data) values
 ('demo-13-a','demo','{"folioProyecto":" A-13 "}'),
 ('demo-13-b','other','{"folioProyecto":"A-13"}'),
 ('demo-13-c','demo','{}'),('demo-13-d','demo','{}');
do $$ begin
 begin
   insert into public.projects(id,user_id,data) values ('demo-13-e','demo','{"folioProyecto":"A-13"}');
   raise exception 'El folio duplicado fue aceptado';
 exception when unique_violation then null;
 end;
end $$;
grant select,delete on public.projects to authenticated;
create policy test_013_access on public.projects for all to authenticated using (true);
set local role authenticated;
do $$ begin
 if not exists(select 1 from public.projects where id='demo-13-a') then raise exception 'Registro invisible'; end if;
 delete from public.projects where id='demo-13-a';
 if found then raise exception 'La política no protegió el historial'; end if;
end $$;
rollback;
