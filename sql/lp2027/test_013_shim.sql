-- CI only. The reconstructed dependency tables have no RLS.
alter table public.companies enable row level security;
alter table public.vehicles enable row level security;
alter table public.project_financials enable row level security;
