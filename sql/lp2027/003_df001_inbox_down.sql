-- LP-2027-DEV-003D
-- PROPUESTA — reversión de 003.
drop trigger if exists trg_lp_inbox_df001_terminal on public.inbox_items;
drop function if exists public.lp_protect_terminal_df001();
drop index if exists public.uq_lp_inbox_df001_assignment;
drop index if exists public.idx_lp_inbox_df001_assigned_status;
drop index if exists public.idx_lp_inbox_df001_quote_version;
