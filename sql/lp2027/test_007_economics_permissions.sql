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
