-- QA-D5 — invariantes del permiso persistente de Economía.
do $$
begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='user_profiles' and column_name='economics_read') then
    raise exception 'Falta user_profiles.economics_read';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='user_profiles' and column_name='economics_write') then
    raise exception 'Falta user_profiles.economics_write';
  end if;
end $$;

insert into auth.users(id,email) values('00000000-0000-0000-0000-000000000701','qa-d5@example.test') on conflict do nothing;
insert into public.user_profiles(id,email,name,role,active,economics_read,economics_write)
values('00000000-0000-0000-0000-000000000701','qa-d5@example.test','QA D5','admin',true,true,false)
on conflict(id) do update set economics_read=excluded.economics_read,economics_write=excluded.economics_write;

do $$
declare r record;
begin
  select economics_read,economics_write into r from public.user_profiles where id='00000000-0000-0000-0000-000000000701';
  if r.economics_read is distinct from true or r.economics_write is distinct from false then
    raise exception 'No se preserva override read=true/write=false';
  end if;
end $$;

-- QA-04A / R-05 — un usuario normal no puede actualizar user_profiles (ni darse Economía).
do $$
begin
  if not (select relrowsecurity from pg_class where oid='public.user_profiles'::regclass) then
    raise exception 'R-05: RLS desactivado en user_profiles';
  end if;
  if exists(select 1 from pg_policies where schemaname='public' and tablename='user_profiles' and cmd in ('UPDATE','ALL','INSERT','DELETE')) then
    raise exception 'R-05: existe una política de escritura sobre user_profiles';
  end if;
end $$;

insert into auth.users(id,email) values('00000000-0000-0000-0000-000000000702','qa-r05@example.test') on conflict do nothing;
insert into public.user_profiles(id,email,name,role,active,economics_read,economics_write)
values('00000000-0000-0000-0000-000000000702','qa-r05@example.test','QA R05','empleado',true,null,null)
on conflict(id) do update set role='empleado',active=true,economics_read=null,economics_write=null;

-- Aun con privilegio UPDATE a nivel tabla (como el default de Supabase), RLS sin política
-- de UPDATE impide que el propio usuario se otorgue Economía o cambie su rol.
begin;
grant update on public.user_profiles to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000702"}';
update public.user_profiles set economics_read=true, economics_write=true, role='admin'
 where id='00000000-0000-0000-0000-000000000702';
reset role;
revoke update on public.user_profiles from authenticated;
commit;

do $$
declare r record;
begin
  select role,economics_read,economics_write into r from public.user_profiles where id='00000000-0000-0000-0000-000000000702';
  if r.role <> 'empleado' or r.economics_read is not null or r.economics_write is not null then
    raise exception 'R-05: un usuario normal pudo modificar su propio perfil (role=%, read=%, write=%)', r.role, r.economics_read, r.economics_write;
  end if;
end $$;
