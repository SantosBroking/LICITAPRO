begin;
alter table fleet.lines add column if not exists spec text not null default 'BASE';
alter table fleet.vehicles add column if not exists spec text not null default 'BASE';
create table if not exists fleet.simulations(
 org text references fleet.companies,id uuid,candidate uuid,bays int not null check(bays between 1 and 50),day date,rows jsonb,
 primary key(org,id),foreign key(org,candidate) references fleet.jobs);
alter table fleet.simulations enable row level security;
drop policy if exists scope on fleet.simulations;
create policy scope on fleet.simulations to fleet_app using(org=current_setting('fleet.org',true)) with check(org=current_setting('fleet.org',true));
grant select,insert on fleet.simulations to fleet_app;
drop trigger if exists preserve on fleet.simulations;
create trigger preserve before update or delete on fleet.simulations for each row execute function fleet.keep();
commit;
