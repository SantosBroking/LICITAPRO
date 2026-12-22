-- B3 candidate: run only in ephemeral CI until B16 is expressly authorized.
begin;
create schema if not exists lp_users_private;
revoke all on schema lp_users_private from public,anon,authenticated;
-- Updating the singleton serializes mutations even at stricter isolation levels:
-- competing transactions at repeatable-read must retry rather than see stale state.
create table if not exists lp_users_private.guard_lock(id integer primary key check(id=1),generation bigint not null);
revoke all on lp_users_private.guard_lock from public,anon,authenticated;
insert into lp_users_private.guard_lock(id,generation) values(1,0) on conflict do nothing;
create or replace function lp_users_private.serialize_profiles()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 update lp_users_private.guard_lock set generation=generation+1 where id=1;
 return null;
end $$;
create or replace function lp_users_private.require_admin_remaining()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not exists(select 1 from public.user_profiles where role='admin' and active is true) then
  raise exception 'B3: último administrador activo' using errcode='23514';
 end if;
 return null;
end $$;
create or replace function lp_users_private.economics_rank(role_name text, r boolean,w boolean)
returns integer language sql immutable set search_path=pg_catalog as $$
 select case when role_name<>'admin' then 0 when coalesce(w,true) then 2 when coalesce(r,false) then 1 else 0 end
$$;
create or replace function lp_users_private.prevent_self_elevation()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare claims jsonb; headers jsonb; actor text;
begin
 if new.role='empleado' and (new.economics_read is true or new.economics_write is true) then
  raise exception 'B3: empleado no puede recibir Economía' using errcode='23514';
 end if;
 if old.role<>'admin' and new.role='admin' and (new.economics_read is null or new.economics_write is null) then
  raise exception 'B3: permisos financieros explícitos al promover' using errcode='23514';
 end if;
 if row(old.role,old.active,old.economics_read,old.economics_write) is not distinct from
    row(new.role,new.active,new.economics_read,new.economics_write) then return new; end if;
 claims:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 headers:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
 if claims->>'role'='service_role' then
   actor:=nullif(headers->>'x-lp-audit-actor','');
   if actor is null or not exists(select 1 from public.user_profiles where id::text=actor and role='admin' and active is true) then
     raise exception 'B3: actor administrador no verificado' using errcode='23514';
   end if;
 else actor:=auth.uid()::text; end if;
 if actor=old.id::text and (
    lp_users_private.economics_rank(new.role,new.economics_read,new.economics_write)>
    lp_users_private.economics_rank(old.role,old.economics_read,old.economics_write)
    or (old.role<>'admin' and new.role='admin') or (old.active is false and new.active is true)) then
   raise exception 'B3: autoelevación prohibida' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function lp_users_private.serialize_profiles(),lp_users_private.require_admin_remaining(),lp_users_private.economics_rank(text,boolean,boolean),lp_users_private.prevent_self_elevation() from public,anon,authenticated;
do $$ begin
 if not exists(select 1 from pg_trigger where tgname='lp_v2_profile_lock' and tgrelid='public.user_profiles'::regclass) then
  create trigger lp_v2_profile_lock before update or delete on public.user_profiles for each statement execute function lp_users_private.serialize_profiles();
  create trigger lp_v2_profile_rank before update on public.user_profiles for each row execute function lp_users_private.prevent_self_elevation();
  create trigger lp_v2_profile_last_admin after update or delete on public.user_profiles for each statement execute function lp_users_private.require_admin_remaining();
 end if;
end $$;
alter table public.user_profiles enable trigger lp_v2_profile_lock;
alter table public.user_profiles enable trigger lp_v2_profile_rank;
alter table public.user_profiles enable trigger lp_v2_profile_last_admin;
-- Only authenticated server endpoints may create/mutate the protected requests.
-- Direct API queries via anon/authenticated are blocked even if a legacy permissive policy exists.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='inbox_items' and policyname='lp_v2_exclusive_inbox_insert') then
  create policy lp_v2_exclusive_inbox_insert on public.inbox_items as restrictive for insert to authenticated,anon
   with check(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta'));
  create policy lp_v2_exclusive_inbox_update on public.inbox_items as restrictive for update to authenticated,anon
   using(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta'))
   with check(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta'));
  create policy lp_v2_exclusive_inbox_delete on public.inbox_items as restrictive for delete to authenticated,anon
   using(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta'));
 else
  alter policy lp_v2_exclusive_inbox_insert on public.inbox_items with check(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta'));
  alter policy lp_v2_exclusive_inbox_update on public.inbox_items using(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta')) with check(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta'));
  alter policy lp_v2_exclusive_inbox_delete on public.inbox_items using(type not in ('proyecto_nuevo','autorizar_participacion','validar_oferta_financiera','aprobar_oferta'));
 end if;
end $$;
-- Existing project JSON is read as a whole by PostgREST: administrators
-- without Economy access use the sanitized operational endpoint instead.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='projects' and policyname='lp_v2_economics_direct_read') then
  create policy lp_v2_economics_direct_read on public.projects as restrictive for select to authenticated
   using(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and (coalesce(p.economics_write,true) or coalesce(p.economics_read,false))));
  create policy lp_v2_economics_direct_update on public.projects as restrictive for update to authenticated
   using(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and coalesce(p.economics_write,true)))
   with check(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and coalesce(p.economics_write,true)));
  create policy lp_v2_economics_direct_insert on public.projects as restrictive for insert to authenticated
   with check(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and coalesce(p.economics_write,true)));
 else
  alter policy lp_v2_economics_direct_read on public.projects using(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and (coalesce(p.economics_write,true) or coalesce(p.economics_read,false))));
  alter policy lp_v2_economics_direct_update on public.projects using(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and coalesce(p.economics_write,true))) with check(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and coalesce(p.economics_write,true)));
  alter policy lp_v2_economics_direct_insert on public.projects with check(exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.active and p.role='admin' and coalesce(p.economics_write,true)));
 end if;
end $$;
commit;
