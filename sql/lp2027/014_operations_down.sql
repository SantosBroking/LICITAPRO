-- Disable the adapter first. Retain original documents, grants history and event data.
begin;
revoke all on schema lp_execution from public;
update lp_execution.members set active=false where active;
commit;
