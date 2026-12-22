import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { newCotizacion,calcCotizacion } from './calc.js';
import { buildFrozenVersion2027,verifyFrozenVersion2027,hasUnfrozenChanges2027,draftFromFrozenVersion2027,preserveQuoteVersionMetadata2027,ENGINE_REF_2027 } from './quote_version_model2027.js';

function cot(uid='11111111-1111-4111-8111-111111111111'){
 const c=newCotizacion('COT-V'); c.quoteUid=uid; c.version='BORRADOR';
 Object.assign(c.partidas[0],{activo:true,cantidad:2,costoMSMS:100000,utilidadDeseada:20000});
 return c;
}

test('engineRef coincide con SHA-256 real de calc.js',()=>{
 const src=fs.readFileSync(new URL('./calc.js',import.meta.url));
 const hash=crypto.createHash('sha256').update(src).digest('hex').slice(0,12);
 assert.equal(ENGINE_REF_2027,'calc.js@'+hash);
});

test('versión congelada fija etiqueta sin mutar borrador y verifica integridad/cálculo',()=>{
 const draft=cot(),before=JSON.stringify(draft);
 const v=buildFrozenVersion2027({cot:draft,number:1,frozenAt:'2027-01-01T00:00:00Z',frozenBy:'admin',pdfContext:{x:1},pdfClienteHtml:'<html>V1</html>'});
 assert.equal(draft.version,'BORRADOR');
 assert.equal(JSON.stringify(draft),before);
 assert.equal(v.snapshot.cot.version,'V1');
 assert.deepEqual(v.snapshot.calc,calcCotizacion(v.snapshot.cot));
 assert.equal(verifyFrozenVersion2027(v).ok,true);
 assert.equal(Object.isFrozen(v),true); assert.equal(Object.isFrozen(v.snapshot),true); assert.equal(Object.isFrozen(v.states),true);
});

test('alteración simulada dispara alerta de integridad y conserva cálculo almacenado',()=>{
 const v=buildFrozenVersion2027({cot:cot(),number:1,frozenAt:'2027-01-01T00:00:00Z',frozenBy:'admin',pdfContext:{},pdfClienteHtml:'x'});
 const tampered=JSON.parse(JSON.stringify(v)); tampered.snapshot.cot.partidas[0].cantidad=99;
 const check=verifyFrozenVersion2027(tampered);
 assert.equal(check.ok,false); assert.equal(check.integrityOk,false); assert.equal(check.calcOk,false);
 assert.notDeepEqual(check.currentCalc,tampered.snapshot.calc);
});

test('crear borrador desde versión preserva quoteUid/basedOn y ZERO DELETE del borrador descartado',()=>{
 const v1=buildFrozenVersion2027({cot:cot(),number:1,frozenAt:'2027-01-01T00:00:00Z',frozenBy:'admin',pdfContext:{},pdfClienteHtml:'x'});
 const current=JSON.parse(JSON.stringify(v1.snapshot.cot)); current.partidas[0].cantidad=7;
 assert.equal(hasUnfrozenChanges2027(current,v1),true);
 const r=draftFromFrozenVersion2027({version:v1,latestVersion:v1,currentCot:current,currentHistory:[],user:{email:'admin@demo.local'},at:'2027-01-02T00:00:00Z'});
 assert.equal(r.discarded,true); assert.equal(r.history.length,1);
 assert.equal(r.draft.quoteUid,v1.quoteUid); assert.equal(r.draft.basedOn,1);
});


test('wrapper conserva quoteUid y basedOn cuando el editor legacy reconstruye cotizacion',()=>{
  const current=cot('55555555-5555-4555-8555-555555555555');
  current.basedOn=2;
  const legacyEdited={folio:current.folio,version:current.version,partidas:JSON.parse(JSON.stringify(current.partidas))};
  legacyEdited.partidas[0].cantidad=9;
  const merged=preserveQuoteVersionMetadata2027(current,legacyEdited);
  assert.equal(merged.quoteUid,current.quoteUid);
  assert.equal(merged.basedOn,2);
  assert.equal(merged.partidas[0].cantidad,9);
});
