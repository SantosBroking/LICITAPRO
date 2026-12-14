#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL required}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
insert into public.reservations(kind,status,sociedad,vehicle_id,project_id,created_by)
values('reserva','activa','BROKING','VEH-CONCURRENT','P-A','admin-a');
SQL
set +e
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
insert into public.reservations(kind,status,sociedad,vehicle_id,project_id,created_by)
values('reserva','activa','BROKING','VEH-CONCURRENT','P-B','admin-b');
SQL
rc=$?
set -e
if [ "$rc" -eq 0 ]; then echo "double commitment unexpectedly succeeded"; exit 1; fi
echo "concurrent double commitment rejected"
