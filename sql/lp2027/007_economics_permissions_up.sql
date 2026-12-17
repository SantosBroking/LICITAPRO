-- LP-2027-QA-04 / QA-D5
-- PROPUESTA únicamente: no aplicar remotamente sin autorización productiva.
-- NULL conserva el acceso por rol; boolean explícito lo sobreescribe.
alter table public.user_profiles
  add column if not exists economics_read boolean,
  add column if not exists economics_write boolean;

comment on column public.user_profiles.economics_read is
  'LP-2027: override nullable de lectura de Economía; NULL = comportamiento por rol.';
comment on column public.user_profiles.economics_write is
  'LP-2027: override nullable de escritura de Economía; NULL = comportamiento por rol.';
