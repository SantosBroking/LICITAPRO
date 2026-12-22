-- Isolated CI only. Test settings and profile changes are rolled back.
begin;
select set_config('request.jwt.claims','{}',true);
update public.user_profiles set active=false where id<>'00000000-0000-4000-8000-000000000081' and role='admin';
update public.user_profiles set economics_read=true,economics_write=false where id='00000000-0000-4000-8000-000000000081';
do $$ begin
 begin
  update public.user_profiles set active=false where id='00000000-0000-4000-8000-000000000081';
  raise exception 'last admin guard failed';
 exception when check_violation then null;end;
end $$;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('request.headers','{"x-lp-audit-actor":"00000000-0000-4000-8000-000000000081"}',true);
do $$ begin
 begin
  update public.user_profiles set economics_write=true where id='00000000-0000-4000-8000-000000000081';
  raise exception 'self escalation guard failed';
 exception when check_violation then null;end;
end $$;
-- Explicit grant to a different profile is permitted.
update public.user_profiles set active=true,economics_read=true,economics_write=true where id='00000000-0000-4000-8000-000000000082';
do $$ begin
 if not exists(select 1 from public.user_profiles where id='00000000-0000-4000-8000-000000000082' and active and economics_write) then raise exception 'valid grant lost';end if;
end $$;
-- Direct RLS access cannot rewrite protected requests.
select set_config('request.jwt.claims','{}',true);
insert into public.inbox_items(id,user_id,type,status,title,created_by,assigned_to,data)
values('00000000-0000-4000-8000-000000000091','31daca2f-17ff-4ce1-83ca-99e2b31094b7','proyecto_nuevo','pendiente','B3 CI synthetic','x@demo.local','audit@demo.local','{}');
grant select,update,delete,insert on public.inbox_items to authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000081"}',true);
set local role authenticated;
update public.inbox_items set status='aprobado' where id='00000000-0000-4000-8000-000000000091';
delete from public.inbox_items where id='00000000-0000-4000-8000-000000000091';
do $$ begin
 begin
  insert into public.inbox_items(id,user_id,type,status,title,data) values('00000000-0000-4000-8000-000000000092','31daca2f-17ff-4ce1-83ca-99e2b31094b7','proyecto_nuevo','aprobado','forged','{}');
  raise exception 'direct protected insert accepted';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.inbox_items where id='00000000-0000-4000-8000-000000000091' and status='pendiente') then raise exception 'direct decision bypass';end if;
end $$;
rollback;
