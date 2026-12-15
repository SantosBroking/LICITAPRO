import test from 'node:test';
import assert from 'node:assert/strict';
import {buildProjectDossier2027,dossierStageForCategory2027,dedupeDocumentLinks2027} from './dossier2027.js';
import {assertLinkableDocument2027,sourceFromProjectDoc2027} from './doc_sources2027.js';
import {createDemoRequirementStore2027} from './doc_requirements2027.js';
import {docsFixtureData2027} from '../demo/fixtures_docs2027.js';

const admin={role:'admin',email:'admin@demo'},employee={role:'empleado',email:'e@demo'};
test('007 stages preserve unknown categories as Sin etapa',()=>{
 assert.equal(dossierStageForCategory2027('Categoría heredada'),'sin_etapa');
});
test('007 localizado never becomes validado implicitly',()=>{
 const f=docsFixtureData2027(),d=buildProjectDossier2027({id:'demo-broking-01',docs:f.documents},{requirements:f.requirements},admin);
 assert.equal(d.requirements.find(r=>r.id==='req-localizado').estado,'localizado');
});
test('007 validation and no-aplicable require admin/history',()=>{
 const store=createDemoRequirementStore2027([{id:'r',subjectId:'p',origin:'bases',sourceRef:'p.1',description:'x',etapa:'contratacion',estado:'localizado',changedBy:'a',changedAt:'2026-01-01'}]);
 assert.throws(()=>store.transition('r','validado',employee),/no autorizado/);
 const v=store.transition('r','validado',admin,{observation:'ok'}); assert.equal(v.validatedBy,'admin@demo');
});
test('007 vencido requires verifiable expiry',()=>{
 const store=createDemoRequirementStore2027([{id:'r',subjectId:'p',origin:'bases',sourceRef:'p.1',description:'x',etapa:'contratacion',estado:'localizado',changedBy:'a',changedAt:'2026-01-01'}]);
 assert.throws(()=>store.transition('r','vencido',admin),/vigencia verificable/);
});
test('007 one source can link five VIN without copies',()=>{
 const f=docsFixtureData2027(),x=dedupeDocumentLinks2027(f.links);
 assert.equal(x.length,5); assert.equal(new Set(x.map(r=>r.source_ref)).size,1);
});
test('007 drive inaccessible and key blocked',()=>{
 const f=docsFixtureData2027(),broken=sourceFromProjectDoc2027(f.documents.find(x=>x.id==='doc-drive-broken'),'BROKING');
 assert.equal(broken.accessible,false);
 assert.throws(()=>assertLinkableDocument2027({name:'firma.key'}),/sensible/);
});
test('007 employee does not gain strategic document categories or writes',()=>{
 const f=docsFixtureData2027();
 const project={id:'p',docs:[...f.documents,{id:'finance',name:'Factura cliente',category:'Facturas',fileUrl:'demo://x'}]};
 const d=buildProjectDossier2027(project,{requirements:[]},employee);
 assert.equal(d.stages.flatMap(s=>s.documents).some(x=>x.id==='finance'),false);
});
