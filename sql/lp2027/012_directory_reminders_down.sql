-- Retain private records, disable access on rollback.
revoke all on public.directory_reminders_v2 from service_role,public,anon,authenticated;