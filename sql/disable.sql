begin;
update fleet.companies set enabled=false;
update fleet.people set active=false;
revoke usage on schema fleet from fleet_app;
commit;
