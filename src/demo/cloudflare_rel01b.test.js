import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../../functions/api/[[path]].js';
import cronWorker from '../../cloudflare/cron-worker.js';

const routes=['admin-users','ai-proxy','get-workspace-data','inbox-create','inbox-list','inbox-update','monthly-email','save-company','save-project','send-email'];
for(const route of routes){
  test('REL-01B Cloudflare Preview fail-closed: '+route,async()=>{
    const r=await onRequest({
      env:{LP_DEPLOY_ENV:'preview'},
      request:new Request('https://preview.example/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    });
    assert.equal(r.status,503);
    const body=await r.json();
    assert.equal(body.ok,false);
    assert.match(body.error,/Deshabilitado fuera de producción/);
  });
}

test('REL-01B cron Preview no intenta enviar correo',async()=>{
  let waited=null;
  const originalFetch=global.fetch;
  global.fetch=async()=>{throw new Error('Preview no debe tocar red');};
  try{
    const result=await cronWorker.scheduled({}, {LP_DEPLOY_ENV:'preview'}, {waitUntil(p){waited=p;}});
    assert.equal(result.status,503);
    assert.equal(result.payload.ok,false);
    assert.ok(waited);
  }finally{global.fetch=originalFetch;}
});
