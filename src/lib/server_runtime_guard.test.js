import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldDisableServer } from './server_runtime_guard.js';

test('server runtime guard cierra todo salvo production', () => {
  assert.equal(shouldDisableServer('production'),false);
  assert.equal(shouldDisableServer('preview'),true);
  assert.equal(shouldDisableServer('development'),true);
  assert.equal(shouldDisableServer(undefined),true);
});
