-- Only ephemeral CI. Never run against Supabase remote.
create schema if not exists storage;
create table if not exists storage.objects(bucket_id text not null,name text not null,metadata jsonb,primary key(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select,update,delete on storage.objects to authenticated;
create policy ci_010_read on storage.objects for select to authenticated using(true);
create policy ci_010_update on storage.objects for update to authenticated using(true) with check(true);
create policy ci_010_delete on storage.objects for delete to authenticated using(true);
