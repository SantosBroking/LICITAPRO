import test from 'node:test';
import assert from 'node:assert/strict';
import { resetDemoData, setDemoProfile, getDemoState } from './client.js';
import { handleDemoApiRequest } from './api.js';

test('API demo carga fixtures y simula correo sin enviarlo',async()=>{
  resetDemoData();
  let r=await handleDemoApiRequest('/api/get-workspace-data');
  let j=await r.json();
  assert.equal(r.status,200); assert.equal(j.ok,true);
  assert.equal(j.data.vehicles.length,20);

  r=await handleDemoApiRequest('/api/send-email',{method:'POST',body:JSON.stringify({to:['x@demo.local'],subject:'demo',html:'demo'})});
  j=await r.json();
  assert.equal(j.message,'Correo simulado — no enviado');
  assert.equal(getDemoState().meta.mailLog.length,1);
});

test('empleado recibe workspace sanitizado',async()=>{
  resetDemoData(); setDemoProfile('demo-eduardo');
  const r=await handleDemoApiRequest('/api/get-workspace-data');
  const j=await r.json();
  assert.equal(j.ok,true);
  assert.equal(j.data.projects.length,9);
  const p=j.data.projects.find(x=>x.id==='demo-broking-01');
  const partida=p?.cotizacion?.partidas?.[0] || {};
  assert.equal(partida.utilidadDeseada,undefined);
  assert.equal(partida.utilidadPct,undefined);
  assert.equal(p?.cotizacion?.retornos,undefined);
});


test('empleado ve Inbox creado por él o asignado a él, igual que producción',async()=>{
  resetDemoData(); setDemoProfile('demo-eduardo');
  const r=await handleDemoApiRequest('/api/inbox-list');
  const j=await r.json();
  assert.equal(j.ok,true);
  assert.ok(j.items.some(i=>i.created_by==='eduardo@demo.local'));
  assert.ok(j.items.some(i=>i.assigned_to==='eduardo@demo.local'));
  assert.ok(j.items.every(i=>i.created_by==='eduardo@demo.local'||i.assigned_to==='eduardo@demo.local'));
});


test('quotes_standalone: empleado no recibe workspace ni acceso por cliente demo',async()=>{
  resetDemoData(); setDemoProfile('demo-mauricio');
  let r=await handleDemoApiRequest('/api/get-workspace-data');
  let j=await r.json();
  assert.equal(Object.prototype.hasOwnProperty.call(j.data,'quotes_standalone'),false);
  const { createDemoClient }=await import('./client.js');
  const sb=createDemoClient();
  const sel=await sb.from('quotes_standalone').select('*');
  assert.equal(sel.error?.message,'no autorizado');
  assert.deepEqual(sel.data,[]);
  assert.equal(sel.count,0);
  const ins=await sb.from('quotes_standalone').insert({id:'forbidden'});
  assert.equal(ins.error?.message,'no autorizado');
  assert.equal(ins.count,0);
  const upd=await sb.from('quotes_standalone').update({clienteNombre:'forbidden'}).eq('id','demo-standalone-broking');
  assert.equal(upd.error?.message,'no autorizado');
  assert.equal(upd.count,0);
  const del=await sb.from('quotes_standalone').delete({count:'exact'}).eq('id','demo-standalone-broking');
  assert.equal(del.error?.message,'no autorizado');
  assert.equal(del.count,0);
  assert.equal(getDemoState().tables.quotes_standalone.some(q=>q.id==='forbidden'),false);
  assert.ok(getDemoState().tables.quotes_standalone.some(q=>q.id==='demo-standalone-broking'));
});
