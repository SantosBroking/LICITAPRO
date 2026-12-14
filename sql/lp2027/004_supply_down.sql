-- LP-2027-DEV-005 — reversión de propuesta 004_supply.
drop trigger if exists trg_receipt_line_incident on public.receipt_lines;
drop trigger if exists trg_receipt_lines_append_only on public.receipt_lines;
drop trigger if exists trg_receipts_append_only on public.receipts;
drop function if exists public.lp2027_mark_receipt_incident();
drop function if exists public.lp2027_append_only();
drop table if exists public.receipt_lines;
drop table if exists public.receipts;
-- No se elimina purchase_orders: es una tabla preexistente productiva.
alter table if exists public.purchase_orders drop constraint if exists purchase_orders_sociedad_check;
alter table if exists public.purchase_orders drop constraint if exists purchase_orders_source_kind_check;
alter table if exists public.purchase_orders drop column if exists source_ref;
alter table if exists public.purchase_orders drop column if exists source_kind;
alter table if exists public.purchase_orders drop column if exists need_ref;
alter table if exists public.purchase_orders drop column if exists sociedad;
