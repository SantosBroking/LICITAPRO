import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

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
