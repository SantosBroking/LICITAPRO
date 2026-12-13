import test from 'node:test';
import assert from 'node:assert/strict';
import { newCotizacion,calcCotizacion } from './calc.js';
import { createQuoteVersions2027,VERSION_STORE_UNAVAILABLE,VERSION_STORE_UNAUTHORIZED,canUseQuoteVersions2027 } from './quote_versions2027.js';
import { preserveQuoteVersionMetadata2027 } from './quote_version_model2027.js';

const admin={role:'admin',email:'santiago@demo.local'},emp={role:'empleado',email:'mauricio@demo.local'};
function harness(runtime='demo'){
 let state={tables:{quote_versions:[],projects:[{id:'p',data:{id:'p',status:'prospecto'}}],inbox_items:[{id:'i'}]},meta:{mailLog:[]}},n=0;
 const store=createQuoteVersions2027({runtime,getState:()=>state,setState:s=>{state=s;},now:()=> '2027-01-0'+Math.min(++n,9)+'T00:00:00Z',uuidFactory:()=> '11111111-1111-4111-8111-111111111111'});
 return {store,state:()=>state};
}
function draft(){const c=newCotizacion('COT-X');Object.assign(c.partidas[0],{activo:true,cantidad:1,costoMSMS:100,utilidadDeseada:20});return c;}
const buildPdf=async({cot})=>({html:'<html>'+cot.version+'</html>',nombreArchivo:'x'});

test('adaptador 003B no expone update/delete y producción falla cerrado sin escritura',async()=>{
 const h=harness('production'),before=JSON.stringify(h.state());
 assert.equal(typeof h.store.update,'undefined'); assert.equal(typeof h.store.delete,'undefined');
 assert.equal(h.store.list(admin,'x').error,VERSION_STORE_UNAVAILABLE);
 assert.equal((await h.store.freeze(admin,{cot:draft(),buildPdf})).error,VERSION_STORE_UNAVAILABLE);
 assert.equal(h.store.draftFrom(admin,{quoteUid:'x',number:1}).error,VERSION_STORE_UNAVAILABLE);
 assert.equal(JSON.stringify(h.state()),before);
});

test('empleado no puede listar, leer, congelar ni crear borrador',async()=>{
 const h=harness(),before=JSON.stringify(h.state());
 assert.equal(h.store.list(emp,'x').error,VERSION_STORE_UNAUTHORIZED);
 assert.equal(h.store.get(emp,'x',1).error,VERSION_STORE_UNAUTHORIZED);
 assert.equal((await h.store.freeze(emp,{cot:draft(),buildPdf})).error,VERSION_STORE_UNAUTHORIZED);
 assert.equal(h.store.draftFrom(emp,{quoteUid:'x',number:1}).error,VERSION_STORE_UNAUTHORIZED);
 assert.equal(JSON.stringify(h.state()),before);
});

test('numeración consecutiva, basedOn, quoteUid estable y congelar no altera proyecto/inbox/correo',async()=>{
 const h=harness(),baseline=JSON.stringify({projects:h.state().tables.projects,inbox:h.state().tables.inbox_items,mail:h.state().meta.mailLog});
 let c=draft();
 const a=await h.store.freeze(admin,{cot:c,note:'primera',config:{},companyObj:null,buildPdf});
 assert.equal(a.ok,true); assert.match(a.draftCot.quoteUid,/^[0-9a-f-]{36}$/); c=a.draftCot;
 c.basedOn=1; c.partidas[0].cantidad=2;
 const b=await h.store.freeze(admin,{cot:c,note:'segunda',config:{},companyObj:null,buildPdf});
 assert.deepEqual(h.store.list(admin,c.quoteUid).data.map(v=>v.number),[1,2]);
 assert.equal(b.data.basedOn,1); assert.equal(b.data.label,'V2');
 assert.deepEqual(b.data.snapshot.calc,calcCotizacion(b.data.snapshot.cot));
 assert.equal(JSON.stringify({projects:h.state().tables.projects,inbox:h.state().tables.inbox_items,mail:h.state().meta.mailLog}),baseline);
});

test('dos congelamientos concurrentes del mismo quoteUid se serializan',async()=>{
 const h=harness(),c=draft();c.quoteUid='22222222-2222-4222-8222-222222222222';
 const results=await Promise.all([
   h.store.freeze(admin,{cot:c,buildPdf,config:{}}),
   h.store.freeze(admin,{cot:c,buildPdf,config:{}})
 ]);
 assert.deepEqual(results.map(x=>x.data.number).sort(),[1,2]);
});


test('versionado nuevo solo está disponible para admin en demo',()=>{
  assert.equal(canUseQuoteVersions2027(admin,'demo'),true);
  assert.equal(canUseQuoteVersions2027(emp,'demo'),false);
  assert.equal(canUseQuoteVersions2027(admin,'production'),false);
});


test('un número congelado nunca se reutiliza: siguiente = max+1 aunque exista hueco',async()=>{
  let state={tables:{quote_versions:[
    {quoteUid:'q-gap',number:1},{quoteUid:'q-gap',number:3}
  ]},meta:{mailLog:[]}};
  const store=createQuoteVersions2027({
    runtime:'demo',getState:()=>state,setState:s=>{state=s;},
    now:()=> '2027-01-05T00:00:00Z',uuidFactory:()=> 'q-gap'
  });
  const c=draft(); c.quoteUid='q-gap';
  const r=await store.freeze(admin,{cot:c,buildPdf,config:{}});
  assert.equal(r.data.number,4);
});

test('costos faltantes advierten pero no bloquean el congelamiento',async()=>{
  const h=harness(),c=draft();
  c.equipo=[{id:'eq-missing',productoId:'x',nombre:'Sin costo',usar:true,vis:true,costoConIVA:0,cnts:[1,0,0,0,0]}];
  const r=await h.store.freeze(admin,{cot:c,buildPdf,config:{}});
  assert.equal(r.ok,true);
  assert.ok((r.data.snapshot.warnings.missingCosts||[]).length>0);
  assert.equal(r.data.states.frozen,true);
  assert.equal(r.data.states.authorization,'no_iniciada');
  assert.equal(r.data.states.presented,false);
});


test('regresión visual: V1 -> edición legacy -> V2 -> edición legacy -> V3 mantiene una sola identidad',async()=>{
  const h=harness();
  let c=draft();
  const v1=await h.store.freeze(admin,{cot:c,buildPdf,config:{}});
  c=v1.draftCot;
  const uid=c.quoteUid;

  // CotizacionTab normaliza a campos legacy y puede omitir metadata 003B.
  let legacy={...c}; delete legacy.quoteUid; delete legacy.basedOn;
  legacy.partidas=JSON.parse(JSON.stringify(legacy.partidas));
  legacy.partidas[0].cantidad=2;
  c=preserveQuoteVersionMetadata2027(c,legacy);
  const v2=await h.store.freeze(admin,{cot:c,buildPdf,config:{}});
  c=v2.draftCot;

  legacy={...c}; delete legacy.quoteUid; delete legacy.basedOn;
  legacy.partidas=JSON.parse(JSON.stringify(legacy.partidas));
  legacy.partidas[0].cantidad=3;
  c=preserveQuoteVersionMetadata2027(c,legacy);
  const v3=await h.store.freeze(admin,{cot:c,buildPdf,config:{}});

  assert.equal(v1.data.quoteUid,uid);
  assert.equal(v2.data.quoteUid,uid);
  assert.equal(v3.data.quoteUid,uid);
  assert.deepEqual(h.store.list(admin,uid).data.map(v=>v.number),[1,2,3]);
});
