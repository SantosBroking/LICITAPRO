import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDemoState, DEMO_STATE_VERSION } from './fixtures.js';
import { normalizeDemoStateVersion } from './client.js';

test('estado demo desactualizado se reinicializa a la fixture actual y conserva perfil válido',()=>{
  const stale={
    version:4,
    meta:{activeProfileId:'demo-mauricio',mailLog:[{old:true}]},
    tables:{quotes_standalone:[{id:'viejo'}],quote_versions:[{quoteUid:'viejo',number:1}]}
  };
  const next=normalizeDemoStateVersion(stale);
  assert.equal(next.version,DEMO_STATE_VERSION);
  assert.equal(next.meta.activeProfileId,'demo-mauricio');
  assert.equal(next.meta.migratedFromVersion,4);
  assert.equal(next.tables.quote_versions.length,3);
  const q=next.tables.quotes_standalone.find(x=>x.id==='demo-standalone-broking');
  const versions=next.tables.quote_versions.filter(v=>v.quoteUid===q.cotizacion.quoteUid).sort((a,b)=>a.number-b.number);
  assert.deepEqual(versions.map(v=>v.number),[1,2]);
  assert.equal(q.cotizacion.partidas[0].cantidad,4);
});

test('estado demo de versión actual no se reinicializa',()=>{
  const current=createInitialDemoState();
  current.meta.marker='keep-me';
  const same=normalizeDemoStateVersion(current);
  assert.equal(same.meta.marker,'keep-me');
  assert.equal(same.version,DEMO_STATE_VERSION);
});
