#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL required}"
ADMIN="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
QUOTE_UID="33333333-3333-4333-8333-333333333333"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<SQL
insert into public.quote(id,currency,display_mode,status,created_by,origin,quote_uid,sociedad,lp_kind,client_name,draft,history)
values ('30000000-0000-4000-8000-000000000001','MXN','COMPONENT_PRICING','DRAFT',
'$ADMIN','lp2027','$QUOTE_UID','SATHRI','standalone','Concurrent CI','{}','[]')
on conflict(id) do nothing;
SQL
call_freeze() {
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -Atc "select number from public.lp_freeze_quote_version(
    '$QUOTE_UID','{\"cot\":{\"partidas\":[]},\"calc\":{\"ventaTotal\":1}}',
    'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
    'calc.js@ci','$ADMIN',now(),null,null,null);"
}
call_freeze >/tmp/lp_a.txt &
P1=$!
call_freeze >/tmp/lp_b.txt &
P2=$!
wait "$P1"
wait "$P2"
RESULT="$(psql "$DATABASE_URL" -Atc "select string_agg(version_number::text,',' order by version_number) from public.quote_version where quote_uid='$QUOTE_UID';")"
test "$RESULT" = "1,2" || { echo "expected concurrent 1,2 got $RESULT"; exit 1; }
echo "concurrency ok: $RESULT"
