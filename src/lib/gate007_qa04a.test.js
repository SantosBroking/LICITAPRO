// LP-2027-QA-04A / R-01 — todo código que consulta las columnas de la 007 debe estar
// registrado en el Gate 007 del RUNBOOK; el script de verificación es de solo lectura.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = rel => readFileSync(new URL(rel, root), 'utf8');
const queriesColumn = src => /select[=(][^\n]*economics_(read|write)/.test(src);

test('Gate 007: cada consulta a economics_read/write está listada en RUNBOOK', ()=>{
  const runbook = read('sql/lp2027/RUNBOOK.md');
  assert.match(runbook, /## Gate 007/);
  const candidates = [...readdirSync(new URL('api/', root)).filter(f=>f.endsWith('.js')).map(f=>'api/'+f), 'src/lib/supabase.js'];
  const dependents = candidates.filter(f => queriesColumn(read(f)));
  assert.deepEqual(dependents.sort(), ['api/admin-users.js','api/get-workspace-data.js','api/save-project.js','src/lib/supabase.js']);
  for (const f of dependents) assert.ok(runbook.includes('`'+f+'`'), f+' no está registrado en el Gate 007');
  assert.match(runbook, /No\*\* se ejecuta automáticamente `007_economics_permissions_down\.sql`/);
});

test('Gate 007: verify_007_preflight.sql es de solo lectura', ()=>{
  const sql = read('sql/lp2027/verify_007_preflight.sql').replace(/--[^\n]*/g,'');
  assert.doesNotMatch(sql, /\b(insert|update|delete|alter|drop|truncate|grant|revoke|create)\b/i);
  assert.match(sql, /GATE 007 NO CUMPLIDO/);
});
