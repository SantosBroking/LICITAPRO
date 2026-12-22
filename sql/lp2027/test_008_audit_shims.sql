-- SOLO CI efímero: tablas mínimas derivadas de metadatos, sin datos reales.
create table if not exists public.vehicles(id text primary key,user_id text not null,project_id text,data jsonb not null,updated_at timestamptz);
create table if not exists public.companies(id text primary key,user_id text not null,data jsonb not null,updated_at timestamptz);
create table if not exists public.config(user_id text primary key,data jsonb not null,updated_at timestamptz);
create table if not exists public.project_financials(project_id text primary key,data jsonb not null,updated_at timestamptz);
create table if not exists public.audit_log(id text primary key,user_id text not null,data jsonb not null,created_at timestamptz default now());
alter table public.audit_log enable row level security;
grant select,insert,update,delete on public.audit_log to authenticated;
grant select,insert,update,delete on public.projects to authenticated,service_role;
grant select,insert,update,delete on public.config to service_role;
create policy ci_audit_read on public.audit_log for select to authenticated using(true);
create policy ci_audit_insert on public.audit_log for insert to authenticated with check(true);
insert into public.config(user_id,data) values('demo-workspace-b2','{}');
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000081','audit@demo.local'),('00000000-0000-4000-8000-000000000082','other@demo.local');
insert into public.user_profiles(id,email,name,role) values('00000000-0000-4000-8000-000000000081','audit@demo.local','Audit Demo','admin'),('00000000-0000-4000-8000-000000000082','other@demo.local','Other Demo','admin');
insert into public.audit_log(id,user_id,data) values('historic-b2','demo-workspace-b2','{"id":"historic-b2","details":"Histórico conservado"}');
