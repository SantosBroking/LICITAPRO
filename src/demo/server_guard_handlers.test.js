import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const files = [
  'admin-users.js','ai-proxy.js','get-workspace-data.js','inbox-create.js','inbox-list.js',
  'inbox-update.js','monthly-email.js','save-company.js','save-project.js','send-email.js'
];

test('los 10 handlers reales responden 503 fuera de production antes de ejecutar lógica', async () => {
  const previous = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = 'preview';
  try {
    for (const file of files) {
      const handler = require('../../api/' + file);
      let statusCode = null;
      let payload = null;
      const res = {
        status(code){ statusCode=code; return this; },
        json(body){ payload=body; return body; },
      };
      await handler({ method:'GET', headers:{}, body:null }, res);
      assert.equal(statusCode,503,file);
      assert.deepEqual(payload,{ok:false,error:'Deshabilitado fuera de producción'},file);
    }
  } finally {
    if (previous === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previous;
  }
});


test('inbox-create productivo mantiene DF-001 inactivo hasta configurar autorizadores',()=>{
  const src=fs.readFileSync(new URL('../../api/inbox-create.js',import.meta.url),'utf8');
  assert.match(src,/AUTHORIZATION_TYPES_2027/);
  assert.ok(src.includes("LP2027_COMMERCIAL_PERSISTENCE"));
  assert.ok(src.includes("UNAVAILABLE:AUTHORIZERS_DEPENDENCY_2027"));
  assert.ok(src.includes("AUTHORIZATION_TYPES_2027.has(type) && !LP2027_COMMERCIAL_PERSISTENCE"));
  assert.ok(src.includes("res.status(409).json({ ok:false, error:AUTHORIZERS_DEPENDENCY_2027 })"));
});
