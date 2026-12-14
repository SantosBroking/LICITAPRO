-- LP-2027-DEV-006 — reversión de propuesta 005_inventory.
drop view if exists public.stock_balances;
drop trigger if exists trg_reservation_guard on public.reservations;
drop trigger if exists trg_inventory_validate_movement on public.inventory_movements;
drop trigger if exists trg_inventory_movements_append_only on public.inventory_movements;
drop function if exists public.lp2027_reservation_guard();
drop function if exists public.lp2027_inventory_validate_movement();
drop function if exists public.lp2027_inventory_append_only();
drop table if exists public.reservations;
drop table if exists public.inventory_movements;
drop table if exists public.stock_items;
