-- New private schema. Bootstrap grants are explicit and outside this migration.
begin;
create schema if not exists lp_execution;
revoke all on schema lp_execution from public;
create table if not exists lp_execution.books(
 workspace text not null, society text not null check(society in ('BROKING','SATHRI')),
 revision integer not null default 0 check(revision>=0),
 state jsonb not null default '{"plans":[],"calendar":[],"rules":[],"scenarios":[],"owners":[]}',
 primary key(workspace,society), check(jsonb_typeof(state)='object')
);
create table if not exists lp_execution.members(
 workspace text not null, society text not null, subject text not null, label text not null,
 active boolean not null default false, admin boolean not null default false,
 finance_read boolean not null default false, finance_write boolean not null default false,
 approver boolean not null default false, signer boolean not null default false,
 primary key(workspace,society,subject),
 foreign key(workspace,society) references lp_execution.books,
 check(admin or not(finance_read or finance_write or approver or signer)),
 check(not finance_write or finance_read)
);
create unique index if not exists lp_one_approver on lp_execution.members(workspace,society) where active and approver;
create table if not exists lp_execution.changes(
 workspace text not null, society text not null, revision integer not null,
 id uuid not null, actor text not null, at timestamptz not null default clock_timestamp(),
 action text not null, plan text, digest text not null, detail jsonb not null,
 primary key(workspace,society,revision), unique(workspace,id),
 foreign key(workspace,society,actor) references lp_execution.members(workspace,society,subject)
);
create table if not exists lp_execution.originals(
 workspace text not null, id uuid not null, sha text not null, bytes bytea not null,
 primary key(workspace,id), foreign key(workspace,id) references lp_execution.changes(workspace,id),
 check(octet_length(bytes) between 8 and 2097152)
);
create table if not exists lp_execution.identities(
 workspace text not null, kind text not null, code text not null, id uuid not null,
 primary key(workspace,kind,code), foreign key(workspace,id) references lp_execution.changes(workspace,id)
);
create or replace function lp_execution.immutable() returns trigger language plpgsql as $$
begin raise exception 'Append only'; end $$;
do $$
declare t text;
begin
 foreach t in array array['books','members','changes','originals','identities'] loop
   execute format('alter table lp_execution.%I enable row level security',t);
   execute format('revoke all on lp_execution.%I from public',t);
   if t not in ('books','members') then
     execute format('drop trigger if exists preserve on lp_execution.%I',t);
     execute format('create trigger preserve before update or delete on lp_execution.%I for each row execute function lp_execution.immutable()',t);
   end if;
 end loop;
end $$;
commit;
