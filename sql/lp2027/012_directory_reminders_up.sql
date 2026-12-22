-- B6 candidate; service-only table, private owner scope enforced by endpoint.
begin;
create table if not exists public.directory_reminders_v2(
 id text primary key, owner_id uuid not null, company_id text not null, data jsonb not null,
 updated_at timestamptz not null default now(), history jsonb not null default '[]'::jsonb
);
alter table public.directory_reminders_v2 enable row level security;
revoke all on public.directory_reminders_v2 from public,anon,authenticated;
grant select,insert,update on public.directory_reminders_v2 to service_role;
create index if not exists directory_reminders_v2_owner on public.directory_reminders_v2(owner_id);
commit;