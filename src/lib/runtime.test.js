import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRuntime } from './runtime.js';

test('resolveRuntime solo permite production en el hostname canónico', () => {
  assert.equal(resolveRuntime('licitapro-beta.vercel.app'),'production');
  for (const host of ['', 'localhost', '127.0.0.1', 'licitapro-git-demo-broking1.vercel.app', 'licitapro-beta.vercel.app.evil.test', 'www.licitapro-beta.vercel.app']) {
    assert.equal(resolveRuntime(host),'demo',host);
  }
});
