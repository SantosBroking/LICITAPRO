// LP-2027-QA-04A / R-03 — no se puede otorgar Economía a usuarios con rol Empleado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resetDemoData, setDemoProfile, getDemoState } from './client.js';
import { handleDemoApiRequest } from './api.js';
import { validateEconomicsOverride2027, EMPLOYEE_ECONOMICS_BLOCKED_2027 } from '../lib/economics_permissions2027.js';
import { getPermissions } from '../lib/permissions.js';

const require = createRequire(import.meta.url);
const post = async body => { const r = await handleDemoApiRequest('/api/admin-users',{ method:'POST', body:JSON.stringify(body) }); return { status:r.status, body:await r.json() }; };
const row = id => (getDemoState().tables.user_profiles||[]).find(x=>x.id===id);

test('QA-04A R-03 regla pura: estado resultante empleado + override true se rechaza', ()=>{
  assert.equal(validateEconomicsOverride2027({ role:'empleado' }, { economics_read:true }).ok, false);
  assert.equal(validateEconomicsOverride2027({ role:'empleado' }, { economics_write:true }).ok, false);
  assert.equal(validateEconomicsOverride2027({ role:'admin', economics_read:true }, { role:'empleado' }).ok, false);
  assert.equal(validateEconomicsOverride2027({ role:'empleado' }, { economics_read:false, economics_write:false }).ok, true);
  assert.equal(validateEconomicsOverride2027({ role:'empleado' }, { economics_read:null, economics_write:null }).ok, true);
  assert.equal(validateEconomicsOverride2027({ role:'admin' }, { economics_read:true, economics_write:false }).ok, true);
  assert.equal(validateEconomicsOverride2027({ role:'admin', economics_read:true }, { role:'empleado', economics_read:null }).ok, true);
});

test('QA-04A R-03 demo: admin no puede otorgar Economía a Eduardo; estado intacto', async ()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  const before = JSON.stringify(row('demo-eduardo'));
  for (const change of [{ economics_read:true }, { economics_write:true }, { economics_read:true, economics_write:false }]) {
    const r = await post({ action:'update', targetId:'demo-eduardo', ...change });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, EMPLOYEE_ECONOMICS_BLOCKED_2027);
  }
  assert.equal(JSON.stringify(row('demo-eduardo')), before);
  // Sin permiso → el payload del empleado sigue sin finance2027.
  setDemoProfile('demo-eduardo');
  const ws = await (await handleDemoApiRequest('/api/get-workspace-data')).json();
  assert.equal(JSON.stringify(ws.data).includes('"finance2027"'), false);
});

test('QA-04A R-03 demo: no se degrada a empleado a quien conserva Economía', async ()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  const r = await post({ action:'update', targetId:'demo-mau', role:'empleado' });
  assert.equal(r.status, 409);
  assert.equal(row('demo-mau').role, 'admin');
  // Quitando primero el override sí procede (comportamiento por rol).
  const ok = await post({ action:'update', targetId:'demo-mau', role:'empleado', economics_read:null, economics_write:null });
  assert.equal(ok.status, 200);
  assert.equal(row('demo-mau').role, 'empleado');
  assert.equal(getPermissions({ role:'empleado' }).verEconomia, false);
});

test('QA-04A R-03 demo: Mau (admin) conserva lectura sin escritura', async ()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  const r = await post({ action:'update', targetId:'demo-thiago', economics_read:true, economics_write:false });
  assert.equal(r.status, 200);
  assert.equal(row('demo-thiago').economics_read, true);
  assert.equal(row('demo-thiago').economics_write, false);
});

test('QA-04A R-03 servidor: api/admin-users.js rechaza Economía para empleado sin PATCH', async ()=>{
  const prevEnv = process.env.VERCEL_ENV, prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY, prevFetch = globalThis.fetch;
  process.env.VERCEL_ENV = 'production'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key-not-real';
  const calls = [];
  globalThis.fetch = async (url, opts={}) => {
    calls.push({ url:String(url), method:opts.method||'GET' });
    const ok = body => ({ ok:true, status:200, json:async()=>body });
    if (String(url).includes('/auth/v1/user')) return ok({ id:'admin-1' });
    if (String(url).includes('user_profiles?id=eq.admin-1')) return ok([{ email:'a@x.test', role:'admin', active:true }]);
    if (String(url).includes('user_profiles?id=eq.emp-1')) return ok([{ id:'emp-1', role:'empleado', active:true, economics_read:null, economics_write:null }]);
    throw new Error('red inesperada en prueba: '+url);
  };
  try {
    const handler = require('../../api/admin-users.js');
    for (const change of [{ economics_read:true }, { economics_write:true }]) {
      let status=null, payload=null;
      const res = { status(c){ status=c; return this; }, json(b){ payload=b; return b; } };
      await handler({ method:'POST', headers:{ authorization:'Bearer t' }, body:{ action:'update', targetId:'emp-1', ...change } }, res);
      assert.equal(status, 409);
      assert.equal(payload.error, EMPLOYEE_ECONOMICS_BLOCKED_2027);
    }
    assert.equal(calls.some(c => c.method === 'PATCH'), false, 'no debe intentar escribir');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevEnv === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = prevEnv;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});
