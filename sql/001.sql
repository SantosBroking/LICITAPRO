begin;
create schema if not exists fleet;
revoke all on schema fleet from public;
set local search_path=fleet,public;
create table if not exists companies (org text primary key, revision int not null default 0, enabled boolean not null default true);
create table if not exists people (
 org text references companies, id text, name text not null, role text not null check(role in ('director','buyer','workshop','treasury','viewer')), active boolean default false, primary key(org,id));
create unique index if not exists single_director on people(org) where active and role='director';
create table if not exists jobs (
 org text references companies, id uuid, number int, title text, customer text, owner text, due date, terms int, created date,
 award text, rejected text, primary key(org,id), unique(org,number),unique(org,award),foreign key(org,owner) references people);
create table if not exists lines (
 org text, id uuid, job uuid, sku text, qty int check(qty>0), prep int, cost bigint, price bigint, primary key(org,id),unique(org,job,sku),
 foreign key(org,job) references jobs);
create table if not exists quotes (
 org text, id uuid, line uuid, supplier text, qty int, cost bigint, freight bigint, arrival date, valid date,
 primary key(org,id),foreign key(org,line) references lines);
create table if not exists orders (
 org text, id uuid, quote uuid, ref text, qty int, amount bigint, due date, primary key(org,id),
 foreign key(org,quote) references quotes, unique(org,quote),unique(org,ref));
create table if not exists deliveries (
 org text, id uuid, job uuid, ref text, issued date, amount bigint, invoice text, due date, promise date,
 primary key(org,id),foreign key(org,job) references jobs,unique(org,ref),unique(org,invoice));
create table if not exists vehicles (
 org text references companies, id uuid, sku text, vin text unique, location text, line uuid, purchase uuid, ready boolean default false, delivery uuid, returned text,
 primary key(org,id),foreign key(org,line) references lines,foreign key(org,purchase) references orders,foreign key(org,delivery) references deliveries);
create table if not exists docs (
 org text, id uuid, job uuid, label text, author text, expires date, reviewer text, verdict boolean, note text,
 primary key(org,id),foreign key(org,job) references jobs,foreign key(org,author) references people, foreign key(org,reviewer) references people,check(author<>reviewer));
create table if not exists entries (
 org text references companies, id uuid, target uuid, amount bigint check(amount>0), ref text, posted date, reversed text,
 primary key(org,id),unique(org,ref));
create table if not exists trials (
 org text references companies, id uuid, label text, params jsonb, result jsonb, primary key(org,id));
create table if not exists events (
 org text, id uuid, revision int, actor text, action text, job uuid, detail jsonb, digest text, at timestamptz default clock_timestamp(),
 primary key(org,id),unique(org,revision),foreign key(org,actor) references people);
create table if not exists files (
 org text, id uuid, sha text, body bytea check(octet_length(body)<=2097152),
 primary key(org,id),foreign key(org,id) references events);
create or replace function fleet.keep() returns trigger language plpgsql as $$begin raise exception 'registro permanente';end$$;
do $$
declare t text;
begin
for t in select tablename from pg_tables where schemaname='fleet' loop
 execute format('alter table fleet.%I enable row level security',t);
 execute format('drop policy if exists scope on fleet.%I',t);
 execute format('create policy scope on fleet.%I to fleet_app using (org=current_setting(''fleet.org'',true)) with check (org=current_setting(''fleet.org'',true))',t);
 if t in ('events','files','trials') then
  execute format('drop trigger if exists preserve on fleet.%I',t);
  execute format('create trigger preserve before update or delete on fleet.%I for each row execute function fleet.keep()',t);
 end if;
end loop;
end $$;
grant usage on schema fleet to fleet_app;
grant select on all tables in schema fleet to fleet_app;
grant insert on jobs,lines,quotes,orders,deliveries,vehicles,docs,entries,trials,events,files to fleet_app;
grant update(revision) on companies to fleet_app;
grant update(award,rejected,owner,due) on jobs to fleet_app;
grant update(line,ready,delivery,returned) on vehicles to fleet_app;
grant update(invoice,due,promise) on deliveries to fleet_app;
grant update(reviewer,verdict,note) on docs to fleet_app;
grant update(reversed) on entries to fleet_app;
commit;
