import test from 'node:test';
import assert from 'node:assert/strict';
import { calcCotizacion } from './calc.js';
import { createQuoteStore2027,QUOTE_STORE_UNAVAILABLE,QUOTE_STORE_UNAUTHORIZED,canUseStandaloneQuotes2027 } from './quote_store2027.js';

const admin={id:'a',name:'Santiago',email:'santiago@demo.local',role:'admin'};
const emp={id:'e',name:'Mauricio',email:'mauricio@demo.local',role:'empleado'};
const state=()=>({tables:{projects:[{id:'existing',data:{id:'existing'}}],quotes_standalone:[]}});
function harness(runtime='demo'){
  let s=state(),writes=0,n=0;
  const store=createQuoteStore2027({
    runtime,getState:()=>s,setState:v=>{s=JSON.parse(JSON.stringify(v));writes++;},
    now:()=> '2027-06-15T12:00:00.000Z',idFactory:()=> 'q'+(++n)
  });
  return {store,getState:()=>s,getWrites:()=>writes};
}

test('adaptador production está fail-closed y no escribe',()=>{
  const h=harness('production');
  assert.deepEqual(h.store.list(admin),{ok:false,error:QUOTE_STORE_UNAVAILABLE,data:[]});
  assert.equal(h.store.create(admin,{sociedad:'BROKING'}).error,QUOTE_STORE_UNAVAILABLE);
  assert.equal(h.store.update(admin,'x',{}).error,QUOTE_STORE_UNAVAILABLE);
  assert.equal(h.store.linkToProject(admin,'x',{id:'p'}).error,QUOTE_STORE_UNAVAILABLE);
  assert.equal(h.getWrites(),0);
});

test('cada operación rechaza empleado sin datos ni escritura',()=>{
  const h=harness();
  assert.deepEqual(h.store.list(emp),{ok:false,error:QUOTE_STORE_UNAUTHORIZED,data:[]});
  assert.equal(h.store.get(emp,'x').error,QUOTE_STORE_UNAUTHORIZED);
  assert.equal(h.store.create(emp,{}).error,QUOTE_STORE_UNAUTHORIZED);
  assert.equal(h.store.update(emp,'x',{}).error,QUOTE_STORE_UNAUTHORIZED);
  assert.equal(h.store.linkToProject(emp,'x',{id:'p'}).error,QUOTE_STORE_UNAUTHORIZED);
  assert.equal(h.getWrites(),0);
});

test('crear independiente usa newCotizacion y no crea proyecto',()=>{
  const h=harness(),before=h.getState().tables.projects.length;
  const r=h.store.create(admin,{sociedad:'BROKING',clienteNombre:'Cliente demo'});
  assert.equal(r.ok,true);
  assert.match(r.data.cotizacion.folio,/^COT-\d{4}-\d{3}$/);
  assert.equal(r.data.cotizacion.version,'V1');
  assert.equal(r.data.linkedProjectId,null);
  assert.equal(h.getState().tables.projects.length,before);
});

test('vincular a proyecto vacío conserva mismo objeto lógico, folio, cálculo e historial',()=>{
  const h=harness();
  const created=h.store.create(admin,{sociedad:'BROKING'}).data;
  created.cotizacion.partidas[0]={...created.cotizacion.partidas[0],activo:true,cantidad:2,costoMSMS:100,utilidadDeseada:20};
  h.store.update(admin,created.id,{cotizacion:created.cotizacion});
  const before=calcCotizacion(created.cotizacion);
  const p={id:'p',name:'Proyecto vacío',status:'prospecto',cotizacion:{}};
  const linked=h.store.linkToProject(admin,created.id,p);
  assert.equal(linked.ok,true);
  assert.equal(linked.project.cotizacion,linked.quote.cotizacion);
  assert.equal(linked.project.cotizacion.folio,created.cotizacion.folio);
  assert.deepEqual(calcCotizacion(linked.project.cotizacion),before);
  assert.equal(linked.quote.history.length,1);
  assert.equal(linked.quote.linkedProjectId,'p');
});

test('vincular a proyecto con cotización queda bloqueado y sin cambios',()=>{
  const h=harness(),created=h.store.create(admin,{sociedad:'SATHRI'}).data;
  const p={id:'p',cotizacion:{folio:'EXISTENTE',partidas:[]}};
  const p0=JSON.stringify(p),q0=JSON.stringify(h.store.get(admin,created.id).data);
  const r=h.store.linkToProject(admin,created.id,p);
  assert.equal(r.ok,false);
  assert.match(r.error,/ya tiene una cotización/i);
  assert.equal(JSON.stringify(p),p0);
  assert.equal(JSON.stringify(h.store.get(admin,created.id).data),q0);
});


test('capacidad nueva solo existe para admin demo',()=>{
  assert.equal(canUseStandaloneQuotes2027(admin,'demo'),true);
  assert.equal(canUseStandaloneQuotes2027(emp,'demo'),false);
  assert.equal(canUseStandaloneQuotes2027(admin,'production'),false);
});

test('crear independiente deja proyectos idénticos, por lo que no entra a grupos, métricas ni Inicio',()=>{
  const h=harness();
  const before=JSON.stringify(h.getState().tables.projects);
  h.store.create(admin,{sociedad:'BROKING'});
  assert.equal(JSON.stringify(h.getState().tables.projects),before);
});


test('quoteUid viaja intacto al vincular y history del borrador puede preservarse',()=>{
  const h=harness(),created=h.store.create(admin,{sociedad:'BROKING'}).data;
  created.cotizacion.quoteUid='44444444-4444-4444-8444-444444444444';
  const discarded=[{action:'discarded_draft_before_restore',at:'2027-06-15T12:00:00Z'}];
  h.store.update(admin,created.id,{cotizacion:created.cotizacion,history:discarded});
  const p={id:'p',name:'Vacío',status:'prospecto',cotizacion:{}};
  const linked=h.store.linkToProject(admin,created.id,p);
  assert.equal(linked.ok,true);
  assert.equal(linked.project.cotizacion.quoteUid,'44444444-4444-4444-8444-444444444444');
  assert.equal(linked.quote.cotizacion.quoteUid,'44444444-4444-4444-8444-444444444444');
  assert.ok(linked.quote.history.some(x=>x.action==='discarded_draft_before_restore'));
  assert.ok(linked.quote.history.some(x=>x.action==='linked'));
});
