import test from 'node:test';
import assert from 'node:assert/strict';
import { resetDemoData, setDemoProfile, getDemoState, setDemoState } from './client.js';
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


test('quote_versions: empleado no recibe datos y RLS demo bloquea todas las operaciones',async()=>{
  resetDemoData(); setDemoProfile('demo-mauricio');
  let r=await handleDemoApiRequest('/api/get-workspace-data');
  let j=await r.json();
  assert.equal(Object.prototype.hasOwnProperty.call(j.data,'quote_versions'),false);
  const { createDemoClient }=await import('./client.js');
  const sb=createDemoClient();
  for(const operation of ['select','insert','update','delete']){
    let q=sb.from('quote_versions');
    if(operation==='select') q=q.select('*');
    if(operation==='insert') q=q.insert({quoteUid:'forbidden'});
    if(operation==='update') q=q.update({note:'forbidden'});
    if(operation==='delete') q=q.delete({count:'exact'});
    const result=await q;
    assert.equal(result.error?.message,'no autorizado',operation);
    assert.equal(result.count,0,operation);
  }
});

test('quote_versions: admin puede leer pero update/delete se rechazan como inmutables',async()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  const { createDemoClient }=await import('./client.js');
  const sb=createDemoClient();
  const sel=await sb.from('quote_versions').select('*');
  assert.equal(sel.error,null); assert.ok(sel.data.length>=8);
  const upd=await sb.from('quote_versions').update({note:'alterado'});
  assert.equal(upd.error?.message,'inmutable'); assert.equal(upd.count,0);
  const del=await sb.from('quote_versions').delete({count:'exact'});
  assert.equal(del.error?.message,'inmutable'); assert.equal(del.count,0);
});


test('quote_versions se recuperan profundamente congeladas en el almacenamiento demo',()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  const state=getDemoState(),v=state.tables.quote_versions[0];
  assert.equal(Object.isFrozen(v),true);
  assert.equal(Object.isFrozen(v.snapshot),true);
  assert.equal(Object.isFrozen(v.states),true);
  const original=v.note;
  assert.throws(()=>{ v.note='mutado'; },TypeError);
  assert.equal(v.note,original);
});


test('DF-001 preview: secuencia completa usa identidad exacta, misma versión y no envía correos',async()=>{
  resetDemoData();
  const baseline=getDemoState();
  const projectBefore=JSON.stringify(baseline.tables.projects.find(r=>r.id==='demo-broking-01').data.status);
  const versionBefore=JSON.stringify(baseline.tables.quote_versions.find(v=>v.quoteUid==='33333333-3333-4333-8333-333333333333'&&v.number===1));
  const mailBefore=baseline.meta.mailLog.length;

  setDemoProfile('demo-santiago');
  const participationId='demo-df001-a-part';
  let r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:participationId,decision:'aprobado'}})});
  let j=await r.json(); assert.equal(j.ok,true); assert.equal(j.item.status,'aprobado');

  const v=getDemoState().tables.quote_versions.find(x=>x.quoteUid==='33333333-3333-4333-8333-333333333333'&&x.number===1);
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'request_offer',projectId:'demo-broking-01',quoteUid:v.quoteUid,versionNumber:1,versionIntegrity:v.integrity}})});
  j=await r.json(); assert.equal(j.ok,true); const mauId=j.item.id;

  setDemoProfile('demo-santiago');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:mauId,decision:'aprobado'}})});
  assert.equal(r.status,403);

  setDemoProfile('demo-mau');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:mauId,decision:'aprobado'}})});
  j=await r.json(); assert.equal(j.ok,true);
  let state=getDemoState(), approvals=state.tables.inbox_items.filter(x=>x.type==='aprobar_oferta'&&x.data?.quoteUid===v.quoteUid&&x.data?.versionNumber===1);
  assert.equal(approvals.length,2);
  const san=approvals.find(x=>x.assigned_to==='santiago@demo.local'),thi=approvals.find(x=>x.assigned_to==='thiago@demo.local');

  setDemoProfile('demo-santiago');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:san.id,decision:'aprobado'}})});
  assert.equal(r.status,200);
  setDemoProfile('demo-thiago');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:thi.id,decision:'aprobado'}})});
  assert.equal(r.status,200);

  setDemoProfile('demo-santiago');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'register_presentation',projectId:'demo-broking-01',quoteUid:v.quoteUid,versionNumber:1,versionIntegrity:v.integrity,note:'Presentación demo'}})});
  j=await r.json(); assert.equal(j.ok,true); assert.equal(j.event.tipo,'oferta_presentada');
  const again=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'register_presentation',projectId:'demo-broking-01',quoteUid:v.quoteUid,versionNumber:1,versionIntegrity:v.integrity}})});
  assert.equal(again.status,409);

  state=getDemoState();
  assert.equal(JSON.stringify(state.tables.projects.find(x=>x.id==='demo-broking-01').data.status),projectBefore);
  assert.equal(JSON.stringify(state.tables.quote_versions.find(x=>x.quoteUid===v.quoteUid&&x.number===1)),versionBefore);
  assert.equal(state.meta.mailLog.length,mailBefore);
});

test('DF-001 decisiones son finales, requieren observación y bloquean admin no registrado',async()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  let r,j,id='demo-df001-a-part';

  setDemoProfile('demo-otro-admin');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:id,decision:'aprobado'}})});
  assert.equal(r.status,403);

  setDemoProfile('demo-santiago');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:id,decision:'cambios_solicitados',observation:''}})});
  assert.equal(r.status,400);
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:id,decision:'cambios_solicitados',observation:'Ajustar alcance'}})});
  assert.equal(r.status,200);
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:id,decision:'aprobado'}})});
  assert.equal(r.status,409);
  const item=getDemoState().tables.inbox_items.find(x=>x.id===id);
  const last=item.history[item.history.length-1];
  assert.equal(last.por,'santiago@demo.local'); assert.equal(last.nombre,'Santiago');
  assert.equal(last.accion,'cambios_solicitados'); assert.equal(last.comentario,'Ajustar alcance');
  assert.match(last.fecha,/[-+]06:00$/);
});

test('DF-001 bloquea alteración de integridad, generic status bypass y oculta autorizaciones al empleado',async()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  let r,j,pid='demo-df001-a-part';
  await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:pid,decision:'aprobado'}})});
  const v=getDemoState().tables.quote_versions.find(x=>x.quoteUid==='33333333-3333-4333-8333-333333333333'&&x.number===1);
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'request_offer',projectId:'demo-broking-01',quoteUid:v.quoteUid,versionNumber:1,versionIntegrity:v.integrity}})});
  j=await r.json(); const id=j.item.id;

  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({id,status:'aprobado'})});
  assert.equal(r.status,403);

  const state=getDemoState(),stored=state.tables.inbox_items.find(x=>x.id===id);
  stored.data.versionIntegrity='alterado';
  setDemoState(state);
  setDemoProfile('demo-mau');
  r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({authorization:{action:'decide',itemId:id,decision:'aprobado'}})});
  assert.equal(r.status,409);

  setDemoProfile('demo-mauricio');
  r=await handleDemoApiRequest('/api/inbox-list'); j=await r.json();
  assert.ok(j.items.every(x=>!['autorizar_participacion','validar_oferta_financiera','aprobar_oferta'].includes(x.type)));
});


test('DF-001 RLS demo bloquea acceso directo del empleado y mutación directa del admin',async()=>{
  resetDemoData();
  const { createDemoClient }=await import('./client.js');
  setDemoProfile('demo-mauricio');
  let sb=createDemoClient();
  let r=await sb.from('inbox_items').select('*');
  assert.equal(r.error?.message,'no autorizado');
  assert.deepEqual(r.data,[]);

  setDemoProfile('demo-santiago');
  sb=createDemoClient();
  const authId='demo-df001-a-part';
  r=await sb.from('inbox_items').update({status:'aprobado'}).eq('id',authId);
  assert.equal(r.error?.message,'decisión DF-001 protegida');
  assert.equal(r.count,0);
  r=await sb.from('inbox_items').delete({count:'exact'}).eq('id',authId);
  assert.equal(r.error?.message,'decisión DF-001 protegida');
  assert.equal(r.count,0);
  r=await sb.from('inbox_items').insert({id:'x',type:'aprobar_oferta'});
  assert.equal(r.error?.message,'decisión DF-001 protegida');
  assert.equal(r.count,0);
  assert.equal(getDemoState().tables.inbox_items.find(x=>x.id===authId).status,'pendiente');
});


test('DF-001 no puede alterarse usando el shape legacy de firma',async()=>{
  resetDemoData(); setDemoProfile('demo-santiago');
  const id='demo-df001-a-part',before=JSON.stringify(getDemoState().tables.inbox_items.find(x=>x.id===id));
  const r=await handleDemoApiRequest('/api/inbox-update',{method:'POST',body:JSON.stringify({firma:{id,versionIntegrity:'alterado',cerrar:true}})});
  const j=await r.json();
  assert.equal(r.status,403); assert.equal(j.ok,false);
  assert.equal(JSON.stringify(getDemoState().tables.inbox_items.find(x=>x.id===id)),before);
});
