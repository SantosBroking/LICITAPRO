import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRuntime,canonicalDemoRedirectUrl,DEMO_CANONICAL_HOST } from './runtime.js';

test('resolveRuntime distingue production, preview de datos existentes y demo', () => {
  assert.equal(resolveRuntime('licitapro-beta.vercel.app'),'production');
  assert.equal(resolveRuntime(DEMO_CANONICAL_HOST),'preview-existing');
  for (const host of ['', 'localhost', '127.0.0.1', 'licitapro-git-demo-broking1.vercel.app', 'licitapro-beta.vercel.app.evil.test', 'www.licitapro-beta.vercel.app']) {
    assert.equal(resolveRuntime(host),'demo',host);
  }
});


test('preview único redirige al hostname canónico conservando ruta y query',()=>{
 const url=canonicalDemoRedirectUrl({
  hostname:'licitapro-50pbw1aml-broking1.vercel.app',
  pathname:'/x',search:'?view=inventory',hash:'#demo'
 });
 assert.equal(url,'https://'+DEMO_CANONICAL_HOST+'/x?view=inventory#demo');
 assert.equal(canonicalDemoRedirectUrl({hostname:DEMO_CANONICAL_HOST,pathname:'/'}),null);
 assert.equal(canonicalDemoRedirectUrl({hostname:'localhost',pathname:'/'}),null);
 assert.equal(canonicalDemoRedirectUrl({hostname:'licitapro-beta.vercel.app',pathname:'/'}),null);
});
