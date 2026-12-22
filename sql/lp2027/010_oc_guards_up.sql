-- B4 candidate only. Install after authorization and real-schema verification in B16.
begin;
create schema if not exists lp_oc_private;
revoke all on schema lp_oc_private from public,anon,authenticated;
create or replace function lp_oc_private.protect_order()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare before_orders jsonb:='[]'; after_orders jsonb:='[]'; claims jsonb; headers jsonb; actor text; prev jsonb; n jsonb; doc jsonb; p text;
begin
 if tg_op<>'INSERT' then before_orders:=coalesce(old.data->'ordenesCompra','[]'::jsonb);end if;
 if tg_op<>'DELETE' then after_orders:=coalesce(new.data->'ordenesCompra','[]'::jsonb);end if;
 if before_orders=after_orders then if tg_op='DELETE' then return old;else return new;end if;end if;
 if jsonb_typeof(before_orders)<>'array' or jsonb_typeof(after_orders)<>'array' then raise exception 'OC: estructura inválida' using errcode='23514';end if;
 if exists(select 1 from jsonb_array_elements(before_orders) as prev_row(item) where not exists(select 1 from jsonb_array_elements(after_orders) as next_row(item) where next_row.item->>'id'=prev_row.item->>'id')) then
  raise exception 'OC: prohibido retirar registro' using errcode='23514';
 end if;
 claims:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
 headers:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
 actor:=nullif(headers->>'x-lp-audit-actor','');
 if claims->>'role' is distinct from 'service_role' or actor is null or not exists(select 1 from public.user_profiles where id::text=actor and role='admin' and active) then
  raise exception 'OC: usa el endpoint de escritura validado' using errcode='42501';
 end if;
 for n in select value from jsonb_array_elements(after_orders) loop
  select value into prev from jsonb_array_elements(before_orders) where value->>'id'=n->>'id' limit 1;
  if prev is not null and prev->>'ocStateV2'='firma' and n->>'ocStateV2'='confirmada' then
   doc:=n->'signedDocumentV2';p:=doc->>'url';
   if p is null or left(p,length('firmas/'||new.id||'/'||(n->>'id')||'/'))<>'firmas/'||new.id||'/'||(n->>'id')||'/' or right(p,4)<>'.pdf'
     or not exists(select 1 from storage.objects so where so.bucket_id='licitapro' and so.name=p and so.metadata->>'mimetype'='application/pdf' and coalesce((so.metadata->>'size')::bigint,0)>0) then
    raise exception 'OC: PDF firmado no comprobado' using errcode='23514';
   end if;
  end if;
 end loop;
 if tg_op='DELETE' then return old;else return new;end if;
end $$;
revoke all on function lp_oc_private.protect_order() from public,anon,authenticated;
do $$ begin
 if not exists(select 1 from pg_trigger where tgname='lp_v2_oc_guard' and tgrelid='public.projects'::regclass) then
 create trigger lp_v2_oc_guard before insert or update or delete on public.projects for each row execute function lp_oc_private.protect_order();
 end if;
end $$;
alter table public.projects enable trigger lp_v2_oc_guard;
-- Restrictive policies block destructive Storage API operations on signed files by app users.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='lp_v2_signed_pdf_no_delete') then
 create policy lp_v2_signed_pdf_no_delete on storage.objects as restrictive for delete to authenticated,anon using(not (bucket_id='licitapro' and name like 'firmas/%'));
 create policy lp_v2_signed_pdf_no_update on storage.objects as restrictive for update to authenticated,anon using(not (bucket_id='licitapro' and name like 'firmas/%')) with check(not (bucket_id='licitapro' and name like 'firmas/%'));
 else
 alter policy lp_v2_signed_pdf_no_delete on storage.objects using(not (bucket_id='licitapro' and name like 'firmas/%'));
 alter policy lp_v2_signed_pdf_no_update on storage.objects using(not (bucket_id='licitapro' and name like 'firmas/%')) with check(not (bucket_id='licitapro' and name like 'firmas/%'));
 end if;
end $$;
commit;
