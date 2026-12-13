-- LP-2027-DEV-003D
-- PROPUESTA — no aplicable sin decisión de Santiago.
-- 003: integridad/índices DF-001 sobre inbox_items existente; sin motor paralelo.

create index if not exists idx_lp_inbox_df001_quote_version
  on public.inbox_items((data->>'quoteUid'),(data->>'versionNumber'))
  where type in ('validar_oferta_financiera','aprobar_oferta');

create index if not exists idx_lp_inbox_df001_assigned_status
  on public.inbox_items(assigned_to,status)
  where type in ('autorizar_participacion','validar_oferta_financiera','aprobar_oferta');

create unique index if not exists uq_lp_inbox_df001_assignment
  on public.inbox_items(type,(data->>'quoteUid'),(data->>'versionNumber'),assigned_to)
  where type in ('autorizar_participacion','validar_oferta_financiera','aprobar_oferta');

create or replace function public.lp_protect_terminal_df001()
returns trigger language plpgsql set search_path to 'pg_catalog','public' as $$
declare
  final_states constant text[] := array['aprobado','rechazado','cambios_solicitados'];
  old_core jsonb;
  new_core jsonb;
begin
  if old.type not in ('autorizar_participacion','validar_oferta_financiera','aprobar_oferta') then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  if old.status = any(final_states) then
    if tg_op='DELETE' then
      raise exception 'LP-2027 DF-001 final item % cannot be deleted',old.id;
    end if;
    old_core := to_jsonb(old) - array['seen_by_admin_at','seen_by_creator_at','updated_at'];
    new_core := to_jsonb(new) - array['seen_by_admin_at','seen_by_creator_at','updated_at'];
    if new_core is distinct from old_core then
      raise exception 'LP-2027 DF-001 final item % is immutable except seen timestamps',old.id;
    end if;
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;

drop trigger if exists trg_lp_inbox_df001_terminal on public.inbox_items;
create trigger trg_lp_inbox_df001_terminal before update or delete on public.inbox_items
for each row execute function public.lp_protect_terminal_df001();
