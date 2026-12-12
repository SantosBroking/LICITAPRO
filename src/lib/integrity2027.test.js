import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson2027,sha256Hex2027,deepFreeze2027 } from './integrity2027.js';

test('SHA-256 003B coincide con vector estándar y JSON canónico ordena llaves',()=>{
  assert.equal(sha256Hex2027('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(canonicalJson2027({b:2,a:{d:4,c:3}}),'{"a":{"c":3,"d":4},"b":2}');
  const x=deepFreeze2027({a:{b:1}});
  assert.equal(Object.isFrozen(x),true); assert.equal(Object.isFrozen(x.a),true);
});
