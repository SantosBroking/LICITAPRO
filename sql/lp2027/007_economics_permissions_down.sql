-- LP-2027-QA-04 / QA-D5 — reversión de esquema únicamente.
alter table public.user_profiles
  drop column if exists economics_write,
  drop column if exists economics_read;
