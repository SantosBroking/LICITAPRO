import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDemoState, DEMO_STATE_VERSION } from './fixtures.js';
import { normalizeDemoStateVersion } from './client.js';

test('estado demo desactualizado actualiza fixtures y conserva cotizaciones de validación del usuario',()=>{
  const stale={
    version:9,
    meta:{activeProfileId:'demo-mauricio',mailLog:[{old:true}]},
    tables:{
      quotes_standalone:[{
        id:'quote-santiago-1',sociedad:'BROKING',clienteNombre:'Prueba Santiago',
        linkedProjectId:null,cotizacion:{quoteUid:'user-quote-uid',partidas:[{cantidad:9}]},history:[]
      }],
      quote_versions:[{quoteUid:'user-quote-uid',number:1,label:'V1',snapshot:{calc:{ventaTotal:123}},integrity:'demo'}]
    }
  };
  const next=normalizeDemoStateVersion(stale);
  assert.equal(next.version,DEMO_STATE_VERSION);
  assert.equal(next.meta.activeProfileId,'demo-mauricio');
  assert.equal(next.meta.migratedFromVersion,9);
  assert.ok(next.tables.quote_versions.length>=8);
  const q=next.tables.quotes_standalone.find(x=>x.id==='demo-standalone-broking');
  const versions=next.tables.quote_versions.filter(v=>v.quoteUid===q.cotizacion.quoteUid).sort((a,b)=>a.number-b.number);
  assert.deepEqual(versions.map(v=>v.number),[1,2]);
  assert.equal(q.cotizacion.partidas[0].cantidad,4);
  const userQuote=next.tables.quotes_standalone.find(x=>x.id==='quote-santiago-1');
  assert.equal(userQuote.clienteNombre,'Prueba Santiago');
  assert.equal(userQuote.cotizacion.quoteUid,'user-quote-uid');
  const userVersions=next.tables.quote_versions.filter(v=>v.quoteUid==='user-quote-uid');
  assert.deepEqual(userVersions.map(v=>v.number),[1]);
  assert.equal(next.meta.preservedValidationQuotes,1);
  assert.equal(next.meta.preservedValidationVersions,1);
});

test('estado demo de versión actual no se reinicializa',()=>{
  const current=createInitialDemoState();
  current.meta.marker='keep-me';
  const same=normalizeDemoStateVersion(current);
  assert.equal(same.meta.marker,'keep-me');
  assert.equal(same.version,DEMO_STATE_VERSION);
});


test('migración restaura cotización vinculada del usuario en proyecto fixture existente',()=>{
  const stale={
    version:9,
    meta:{activeProfileId:'demo-santiago'},
    tables:{
      quotes_standalone:[{
        id:'quote-linked-user',sociedad:'BROKING',clienteNombre:'Prueba vinculada',
        linkedProjectId:'demo-broking-01',cotizacion:{quoteUid:'linked-user-uid',partidas:[{cantidad:77}]},history:[]
      }],
      quote_versions:[{quoteUid:'linked-user-uid',number:1,label:'V1',snapshot:{calc:{ventaTotal:777}},integrity:'demo'}]
    }
  };
  const next=normalizeDemoStateVersion(stale);
  const project=next.tables.projects.find(r=>r.id==='demo-broking-01').data;
  assert.equal(project.cotizacion.quoteUid,'linked-user-uid');
  assert.equal(project.cotizacion.partidas[0].cantidad,77);
});
