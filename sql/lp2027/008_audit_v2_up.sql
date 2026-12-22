-- B2 / B16 candidate: NO ejecutar en Production sin autorización expresa.
-- Conserva la tabla audit_log existente y todo su histórico.
begin;
create schema if not exists lp_audit_private;
revoke all on schema lp_audit_private from public, anon, authenticated;
create or replace function lp_audit_private.redact(v jsonb,k text default '')
returns jsonb language plpgsql immutable set search_path=pg_catalog as $$
declare t text;
begin
 if v is null then return null; end if;
 if k ~* '((^|[.])(authorization|token)$|password|secret|credential|api.?key|resend.?key|service.?role.?key|access.?token|refresh.?token|private.?key|llave.?correo|clave.?correo)' then
   return to_jsonb('[credencial omitida]'::text);
 end if;
 if jsonb_typeof(v)='object' then
   return coalesce((select jsonb_object_agg(e.key,lp_audit_private.redact(e.value,e.key)) from jsonb_each(v) e),'{}'::jsonb);
 elsif jsonb_typeof(v)='array' then
   return coalesce((select jsonb_agg(lp_audit_private.redact(e.value,k) order by e.ord) from jsonb_array_elements(v) with ordinality e(value,ord)),'[]'::jsonb);
 elsif jsonb_typeof(v)='string' then
   t:=v#>>'{}';
   if t ~* '^data:.*;base64,' then return to_jsonb('[contenido de archivo omitido]'::text); end if;
   if t ~ '^(re_[A-Za-z0-9_-]{12,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$' then return to_jsonb('[credencial omitida]'::text); end if;
   if t ~* '^https?://.*[?&](token|signature|key|credential|x-amz-signature)=' then return to_jsonb(split_part(t,'?',1)||' [firma omitida]'); end if;
 end if;
 return v;
end $$;
create or replace function lp_audit_private.diff(a jsonb,b jsonb,p text default '')
returns jsonb language plpgsql immutable set search_path=pg_catalog as $$
declare k text; out_rows jsonb:='[]'::jsonb;
begin
 if a is not distinct from b then return out_rows; end if;
 if jsonb_typeof(a)='object' and jsonb_typeof(b)='object' and p !~* '((^|[.])(authorization|token)$|password|secret|credential|api.?key|resend.?key|service.?role.?key|access.?token|refresh.?token|private.?key|llave.?correo|clave.?correo)' then
  for k in select key from jsonb_object_keys(a) as aa(key) union select key from jsonb_object_keys(b) as bb(key) loop
   out_rows:=out_rows||lp_audit_private.diff(a->k,b->k,case when p='' then k else p||'.'||k end);
  end loop;
  return out_rows;
 end if;
 return jsonb_build_array(jsonb_build_object('field',case when p='' then 'registro' else p end,'before',lp_audit_private.redact(a,p),'after',lp_audit_private.redact(b,p),'beforePresent',a is not null,'afterPresent',b is not null));
end $$;
create or replace function lp_audit_private.record_change()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare a jsonb; b jsonb; d jsonb; row_data jsonb; claims jsonb; headers jsonb; actor text; actor_name text; workspace text; workspace_count integer; entity_id text; event_id text; reason text; action_name text; at_time timestamptz:=clock_timestamp();
begin
 if TG_OP<>'INSERT' then a:=to_jsonb(OLD)-'updated_at'-'created_at'-'seen_by_admin_at'-'seen_by_creator_at'; end if;
 if TG_OP<>'DELETE' then b:=to_jsonb(NEW)-'updated_at'-'created_at'-'seen_by_admin_at'-'seen_by_creator_at'; end if;
 d:=lp_audit_private.diff(a,b);
 if jsonb_array_length(d)=0 then if TG_OP='DELETE' then return OLD; else return NEW; end if; end if;
 row_data:=coalesce(b,a);
 workspace:=row_data->>'user_id';
 if workspace is null and row_data->>'project_id' is not null then
   select user_id into workspace from public.projects where id=row_data->>'project_id';
 end if;
 if workspace is null then
   select count(distinct user_id),min(user_id) into workspace_count,workspace from public.config;
   if workspace_count<>1 then raise exception 'B2: workspace no inequívoco'; end if;
 end if;
 claims:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 headers:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
 if claims->>'role'='service_role' then
   -- El cliente normal no puede suplantar actor mediante esta cabecera.
   actor:=nullif(headers->>'x-lp-audit-actor','');
 else actor:=auth.uid()::text; end if;
 if actor is not null then
   select name into actor_name from public.user_profiles where id::text=actor;
   if actor_name is null then actor:=null; end if;
 end if;
 actor_name:=coalesce(actor_name,'Actor no identificado');
 entity_id:=coalesce(row_data->>'id',row_data->>'project_id',row_data->>'user_id','sin identificador');
 event_id:='audit-'||gen_random_uuid()::text;
 action_name:=case TG_OP when 'INSERT' then 'creación' when 'DELETE' then 'retiro' else 'actualización' end;
 if TG_OP='UPDATE' and coalesce(a#>>'{data,archived}','false')<>'true' and b#>>'{data,archived}'='true' then action_name:='archivo'; end if;
 if TG_OP='UPDATE' and a#>>'{data,archived}'='true' and coalesce(b#>>'{data,archived}','false')<>'true' then action_name:='restauración'; end if;
 reason:=coalesce(
 case when a#>>'{data,archivedReason}' is distinct from b#>>'{data,archivedReason}' then nullif(b#>>'{data,archivedReason}','') end,
 case when a#>>'{data,motivo}' is distinct from b#>>'{data,motivo}' then nullif(b#>>'{data,motivo}','') end,
 case when a#>>'{data,reason}' is distinct from b#>>'{data,reason}' then nullif(b#>>'{data,reason}','') end,
 case when a#>>'{data,comentario}' is distinct from b#>>'{data,comentario}' then nullif(b#>>'{data,comentario}','') end,
 case when a#>'{data,statusHistory}' is distinct from b#>'{data,statusHistory}' then nullif(b#>>'{data,statusHistory,-1,motivo}','') end,
 case when a->'history' is distinct from b->'history' then nullif(b#>>'{history,-1,comentario}','') end,
 'Motivo no capturado; cambio confirmado');
 insert into public.audit_log(id,user_id,created_at,data) values(event_id,workspace,at_time,jsonb_build_object(
 'id',event_id,'timestamp',at_time,'userId',actor,'userName',actor_name,'action',action_name,'entity',TG_TABLE_NAME,'entityId',entity_id,'reason',lp_audit_private.redact(to_jsonb(reason),'reason'),'details',(select string_agg(e->>'field',', ') from jsonb_array_elements(d) e),'changes',d,'source','db-trigger','es_prueba',false));
 if TG_OP='DELETE' then return OLD; else return NEW; end if;
end $$;
revoke all on function lp_audit_private.redact(jsonb,text), lp_audit_private.diff(jsonb,jsonb,text),lp_audit_private.record_change() from public,anon,authenticated;
-- Tablas activas confirmadas en el esquema. Los futuros módulos agregan su cobertura al habilitarse.
do $$ declare t text; begin
 foreach t in array array['projects','vehicles','companies','config','project_financials','user_profiles','inbox_items'] loop
   if to_regclass('public.'||t) is null then raise exception 'B2: falta tabla %',t; end if;
   if not exists(select 1 from pg_trigger where tgname='lp_v2_audit_change' and tgrelid=to_regclass('public.'||t)) then
     execute format('create trigger lp_v2_audit_change after insert or update or delete on public.%I for each row execute function lp_audit_private.record_change()',t);
   end if;
   execute format('alter table public.%I enable trigger lp_v2_audit_change',t);
 end loop;
end $$;
-- RLS restrictiva: conserva políticas anteriores; impide fabricar/editar/borrar historial.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='audit_log' and policyname='lp_v2_audit_no_insert') then
   create policy lp_v2_audit_no_insert on public.audit_log as restrictive for insert to authenticated,anon with check(false);
   create policy lp_v2_audit_no_update on public.audit_log as restrictive for update to authenticated,anon using(false) with check(false);
   create policy lp_v2_audit_no_delete on public.audit_log as restrictive for delete to authenticated,anon using(false);
   create policy lp_v2_audit_read_guard on public.audit_log as restrictive for select to authenticated,anon using(false);
 else
   alter policy lp_v2_audit_no_insert on public.audit_log with check(false);
   alter policy lp_v2_audit_no_update on public.audit_log using(false) with check(false);
   alter policy lp_v2_audit_no_delete on public.audit_log using(false);
   alter policy lp_v2_audit_read_guard on public.audit_log using(false);
 end if;
end $$;
-- Lectura mediante API autenticada, con permiso financiero por persona.
commit;
