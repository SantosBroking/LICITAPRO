-- Preserve all historical line and quote IDs. Number existing rows in their old display order.
begin;
alter table fleet.jobs add column if not exists sheet jsonb;
alter table fleet.lines add column if not exists slot int;
alter table fleet.lines add column if not exists enabled boolean not null default true;
alter table fleet.lines add column if not exists edition int not null default 1;
alter table fleet.quotes add column if not exists edition int not null default 1;
alter table fleet.lines add column if not exists sale_total bigint;
with ranked as (
 select org,id,row_number() over(partition by org,job order by id) as position from fleet.lines
)
update fleet.lines l set slot=r.position from ranked r where r.org=l.org and r.id=l.id and l.slot is null;
update fleet.lines set sale_total=price*qty where sale_total is null;
alter table fleet.lines alter column slot set not null;
alter table fleet.lines alter column sale_total set not null;
create unique index if not exists line_position on fleet.lines(org,job,slot);
alter table fleet.lines drop constraint if exists lines_org_job_sku_key;
create unique index if not exists quote_folio on fleet.jobs(org,(sheet->>'folio')) where sheet->>'folio' is not null;
grant update(sheet) on fleet.jobs to fleet_app;
grant update(sku,spec,qty,prep,cost,price,sale_total,enabled,edition) on fleet.lines to fleet_app;
commit;
