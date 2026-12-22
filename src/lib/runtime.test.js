import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRuntime,canonicalDemoRedirectUrl,DEMO_CANONICAL_HOST,IS_DEMO,IS_PREVIEW_EXISTING } from './runtime.js';

test('B0: solo el hostname productivo exacto usa producción',()=>{
  assert.equal(resolveRuntime('licitapro-beta.vercel.app'),'production');
  for(const host of ['', 'localhost', '127.0.0.1', DEMO_CANONICAL_HOST,
    'licitapro-50pbw1aml-broking1.vercel.app',
    'licitapro-git-lp-v2-b0-aislamiento-broking1.vercel.app',
    'licitapro-beta.vercel.app.evil.test', 'www.licitapro-beta.vercel.app']){
    assert.equal(resolveRuntime(host),'demo',host);
  }
  assert.equal(IS_DEMO,true);
  assert.equal(IS_PREVIEW_EXISTING,false);
});

test('B0: ningún preview redirige al antiguo entorno conectado a datos reales',()=>{
  for(const hostname of [DEMO_CANONICAL_HOST,'localhost','licitapro-50pbw1aml-broking1.vercel.app','licitapro-beta.vercel.app']){
    assert.equal(canonicalDemoRedirectUrl({hostname,pathname:'/x',search:'?view=inventory',hash:'#demo'}),null);
  }
});
