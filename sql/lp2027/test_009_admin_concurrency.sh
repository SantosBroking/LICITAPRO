#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?isolated DB CI only}"
# Only the CI database; restore all original active flags after the race.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
create table public.ci_b3_restore_flags as select id,active from public.user_profiles;
update public.user_profiles set active=(id in ('00000000-0000-4000-8000-000000000081','00000000-0000-4000-8000-000000000082')) where role='admin';
SQL
trap 'psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "update public.user_profiles p set active=r.active from public.ci_b3_restore_flags r where p.id=r.id; drop table public.ci_b3_restore_flags;"' EXIT
set +e
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL' >/tmp/b3-admin-a.log 2>&1 &
begin;
update public.user_profiles set active=false where id='00000000-0000-4000-8000-000000000081';
select pg_sleep(1);
commit;
SQL
pid=$!
sleep 0.2
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL' >/tmp/b3-admin-b.log 2>&1
begin;
update public.user_profiles set active=false where id='00000000-0000-4000-8000-000000000082';
commit;
SQL
rc2=$?
wait "$pid"; rc1=$?
set -e
count="$(psql "$DATABASE_URL" -At -c "select count(*) from public.user_profiles where role='admin' and active")"
if [[ "$count" != "1" || ( "$rc1" == "0" && "$rc2" == "0" ) || ( "$rc1" != "0" && "$rc2" != "0" ) ]]; then
 cat /tmp/b3-admin-a.log /tmp/b3-admin-b.log; echo "B3 race failed: $count admins, exit $rc1/$rc2";exit 1
fi
echo "B3 concurrent last-admin guard passed"
