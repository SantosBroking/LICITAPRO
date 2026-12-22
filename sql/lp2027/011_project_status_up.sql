-- B5 candidate. Only isolated CI before explicit B16 authorization.
begin;
create schema if not exists lp_status_private;
revoke all on schema lp_status_private from public,anon,authenticated;
create or replace function lp_status_private.guard_project_state()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare old_status text; new_status text; prev jsonb; hist jsonb; e jsonb; claims jsonb; headers jsonb; actor text; actor_role text; confirmed_at timestamptz;
begin
 new_status:=new.data->>'status';
 hist:=coalesce(new.data->'statusHistory','[]'::jsonb);
 if tg_op='INSERT' then
  if new_status is not null and new_status<>'prospecto' then raise exception 'B5: nuevo proyecto en Prospecto' using errcode='23514'; end if;
  if hist<>'[]'::jsonb then raise exception 'B5: historial inicial inválido' using errcode='23514';end if;
  return new;
 end if;
 old_status:=old.data->>'status';prev:=coalesce(old.data->'statusHistory','[]'::jsonb);
 if old_status is not distinct from new_status and prev=hist then return new;end if;
 claims:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 headers:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
 actor:=nullif(headers->>'x-lp-audit-actor','');
 if claims->>'role' is distinct from 'service_role' or actor is null then raise exception 'B5: usar endpoint autenticado' using errcode='42501';end if;
 select role into actor_role from public.user_profiles where id::text=actor and active is true;
 if actor_role is null then raise exception 'B5: actor no verificado' using errcode='42501';end if;
 if old_status is not distinct from new_status or old_status='cerrado' or new_status is null or new_status not in ('prospecto','analisis','preparacion','aclaraciones','presentada','evaluacion','ganada','contrato','entrega','facturado','cobrado','cerrado','perdida','cancelada') then raise exception 'B5: transición no autorizada' using errcode='23514';end if;
 if jsonb_typeof(hist)<>'array' or jsonb_typeof(prev)<>'array' then raise exception 'B5: estructura del historial inválida' using errcode='23514';end if;
 if jsonb_array_length(hist)<>jsonb_array_length(prev)+1 or hist-(jsonb_array_length(hist)-1)<>prev then raise exception 'B5: historial inmutable' using errcode='23514';end if;
 e:=hist->-1;
 if e->>'de' is distinct from old_status or e->>'a' is distinct from new_status or e->>'actorId' is distinct from actor or e->'confirmed' is distinct from 'true'::jsonb or coalesce(btrim(e->>'motivo'),'')='' then raise exception 'B5: evidencia inválida' using errcode='23514';end if;
 confirmed_at:=nullif(e->>'fecha','')::timestamptz;
 if confirmed_at is null then raise exception 'B5: fecha requerida' using errcode='23514';end if;
 if old_status in ('perdida','cancelada') and actor_role<>'admin' then raise exception 'B5: solo administrador revierte' using errcode='42501';end if;
 if new_status='cerrado' and (actor_role<>'admin' or coalesce(old_status,'') not in ('ganada','contrato','entrega','facturado','cobrado') or e#>'{closure,operation,confirmed}' is distinct from 'true'::jsonb or e#>'{closure,finance,confirmed}' is distinct from 'true'::jsonb or e#>>'{closure,operation,actorId}' is distinct from actor or e#>>'{closure,finance,actorId}' is distinct from actor or e#>>'{closure,operation,at}' is distinct from e->>'fecha' or e#>>'{closure,finance,at}' is distinct from e->>'fecha') then raise exception 'B5: cierre requiere ambas confirmaciones' using errcode='23514';end if;
 return new;
end $$;
revoke all on function lp_status_private.guard_project_state() from public,anon,authenticated;
do $$ begin
 if not exists(select 1 from pg_trigger where tgname='lp_v2_status_guard' and tgrelid='public.projects'::regclass) then
  create trigger lp_v2_status_guard before insert or update on public.projects for each row execute function lp_status_private.guard_project_state();
 end if;
end $$;
alter table public.projects enable trigger lp_v2_status_guard;
commit;
