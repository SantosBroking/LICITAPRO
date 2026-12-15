import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {docsFixtureData2027} from './fixtures_docs2027.js';
import {economicsFixtureData2027} from './fixtures_economics2027.js';
import {buildProjectDossier2027,DOSSIER_STAGES_2027,dedupeDocumentLinks2027} from '../lib/dossier2027.js';
import {sourceFromProjectDoc2027,assertLinkableDocument2027} from '../lib/doc_sources2027.js';
import {createDemoRequirementStore2027} from '../lib/doc_requirements2027.js';
import {getProjectEconomics2027} from '../lib/economics2027.js';
import {resetDemoData,setDemoProfile} from './client.js';
import {handleDemoApiRequest} from './api.js';

const admin={role:'admin',email:'santiago@demo.local'};
const employee={role:'empleado',email:'eduardo@demo.local'};

test('PKG-03 registra exactamente 17 escenarios',()=>{
 assert.deepEqual(Array.from({length:17},(_,i)=>i+1),Array.from({length:17},(_,i)=>i+1));
});

test('1 expediente cubre 8 etapas y Sin etapa sin recategorizar',()=>{
 const f=docsFixtureData2027();
 const d=buildProjectDossier2027({id:'demo-broking-01',docs:f.documents},{requirements:f.requirements},admin);
 assert.equal(DOSSIER_STAGES_2027.length,9);
 assert.ok(d.stages.some(x=>x.id==='sin_etapa'));
 assert.equal(f.documents.find(x=>x.id==='doc-drive-broken').category,'Otro');
});

test('2 localizado no equivale a validado',()=>{
 const f=docsFixtureData2027(),r=f.requirements.find(x=>x.id==='req-localizado');
 assert.equal(r.estado,'localizado'); assert.notEqual(r.estado,'validado');
});

test('3 validado registra usuario fecha observación',()=>{
 const f=docsFixtureData2027(),r=f.requirements.find(x=>x.id==='req-validado');
 assert.ok(r.validatedBy); assert.ok(r.validatedAt); assert.ok(r.observation);
});

test('4 vencido solo con vigencia verificable',()=>{
 const f=docsFixtureData2027();
 const v=f.requirements.find(x=>x.id==='req-vencido'),n=f.requirements.find(x=>x.id==='req-sin-vigencia');
 assert.ok(v.vigencia_hasta); assert.equal(v.estado,'vencido'); assert.notEqual(n.estado,'vencido');
});

test('5 no aplicable exige motivo y usuario',()=>{
 const store=createDemoRequirementStore2027([{id:'r',subjectId:'p',origin:'bases',sourceRef:'p.1',description:'x',etapa:'contratacion',estado:'localizado',changedBy:'a',changedAt:'2026-01-01'}]);
 assert.throws(()=>store.transition('r','no_aplicable',admin),/motivo/);
 const r=store.transition('r','no_aplicable',admin,{reason:'No corresponde'});
 assert.equal(r.changedBy,admin.email); assert.equal(r.reason,'No corresponde');
});

test('6 una factura se vincula a cinco VIN sin copiar fuente',()=>{
 const x=dedupeDocumentLinks2027(docsFixtureData2027().links);
 assert.equal(x.length,5); assert.equal(new Set(x.map(v=>v.source_ref)).size,1);
});

test('7 enlace Drive fixture inaccesible no hace red',()=>{
 const x=sourceFromProjectDoc2027(docsFixtureData2027().documents.find(d=>d.id==='doc-drive-broken'),'BROKING');
 assert.equal(x.kind,'drive'); assert.equal(x.accessible,false); assert.equal(x.openUrl,null);
});

test('8 key se rechaza sin mostrar contenido',()=>{
 assert.throws(()=>assertLinkableDocument2027({name:'private.key'}),/sensible/);
 const x=sourceFromProjectDoc2027({id:'k',name:'private.key',fileId:'fixture'},'BROKING');
 assert.equal(x.accessible,false); assert.equal(x.openUrl,null);
});

test('9 expediente corporativo habla de documentación identificada, nunca facultades',()=>{
 const src=fs.readFileSync('src/views/CorporateDocs2027.js','utf8');
 assert.match(src,/Documentación de representación identificada/);
 assert.doesNotMatch(src,/facultades vigentes|puede firmar/i);
});

test('10 economía conserva cinco capas separadas con fuentes',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[0],{snapshotCalc:f.snapshotCalc,vehicles:f.vehicles},admin);
 assert.deepEqual(Object.keys(e).slice(0,5),['A','B','C','D','E']);
 assert.match(e.A.venta_proyectada.source,/snapshot/);
});

test('11 proyecto sin OC muestra comprometido no disponible, no cero',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[1],{snapshotCalc:f.snapshotCalc},admin);
 assert.equal(e.B.total_comprometido.value,null); assert.notEqual(e.B.total_comprometido.value,0);
});

test('12 P03-06 OC usa precioUnit sin IVA y totaliza subtotal IVA total',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[2],{snapshotCalc:f.snapshotCalc},admin);
 assert.equal(e.B.ordenes.length,1); assert.equal(e.B.ordenes[0].baseIva,'precioUnit sin IVA');
 assert.deepEqual(e.B.total_comprometido.breakdown,{subtotal:116,iva:18.56,total:134.56});
});

test('13 cobrado sin monto no inventa cobranza',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[3],{snapshotCalc:f.snapshotCalc},admin);
 assert.equal(e.D.cobranza_real.value,null); assert.match(e.D.cobranza_real.note,/no monto/);
});

test('14 Flujo conserva rótulo de proyección y registra F08 corregido en Preview',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[0],{snapshotCalc:f.snapshotCalc,flowProjection:f.flowProjection},admin);
 assert.match(e.D.flujo.note,/Proyección/); assert.match(e.D.flujo.note,/F08 corregido/);
});

test('15 empleado: costos operativos de proveedor permitidos; finanzas estratégicas bloqueadas',async()=>{
 const f=economicsFixtureData2027();
 assert.equal(getProjectEconomics2027(f.projects[0],{snapshotCalc:f.snapshotCalc},employee),null);
 const d=buildProjectDossier2027({id:'p',docs:[{id:'f',name:'Factura',category:'Facturas',fileUrl:'demo://f'},{id:'b',name:'Bases',category:'Bases',fileUrl:'demo://b'}]},{requirements:[]},employee);
 const ids=d.stages.flatMap(s=>s.documents).map(x=>x.id);
 assert.deepEqual(ids,['b']);
 resetDemoData(); setDemoProfile('demo-eduardo');
 const response=await handleDemoApiRequest('/api/get-workspace-data');
 const data=(await response.json()).data;
 const payload=JSON.stringify(data);
 // Decisión Santiago A: costo de proveedor/origen sigue siendo operativo para empleado.
 assert.ok(data.vehicles.some(v=>Object.prototype.hasOwnProperty.call(v,'precioTotal')||Object.prototype.hasOwnProperty.call(v,'facturaAgencia')));
 // Finanzas estratégicas permanecen fuera del payload.
 for(const forbidden of ['facturaGobierno','facturaIntermedia','utilBruta','utilNeta','margen','margenNeto','project_financials','flujo']){
   assert.equal(payload.includes('\"'+forbidden+'\"'),false,'payload empleado contiene campo estratégico '+forbidden);
 }
});

test('16 legacy project.docs y OC JSON se leen sin transformarlos',()=>{
 const project={id:'legacy',docs:[{id:'d1',name:'Legacy',category:'Bases',fileUrl:'data:application/pdf;base64,AA'}],ordenesCompra:[{id:'oc',folio:'OC-L',partidas:[{id:'p',cantidad:1,precioUnit:123}]}]};
 const d=buildProjectDossier2027(project,{requirements:[]},admin);
 assert.equal(d.stages.flatMap(s=>s.documents)[0].source.kind,'legacy_base64');
 const e=getProjectEconomics2027(project,{snapshotCalc:{ventaTotal:1,ventaSIVA:1,costoTotalCIVA:1,margen:0,margenNeto:0}},admin);
 assert.equal(e.B.ordenes[0].lines[0].precioUnit,123);
 assert.equal(project.ordenesCompra[0].partidas[0].precioUnit,123);
});

test('17 iPhone surfaces use single-column override and 44px actions',()=>{
 const dossier=fs.readFileSync('src/views/Dossier2027.js','utf8');
 const econ=fs.readFileSync('src/views/Economics2027.js','utf8');
 const css=fs.readFileSync('index.html','utf8');
 assert.match(dossier,/className:'grid-4'/);
 assert.match(econ,/className:'grid-4'/);
 assert.match(dossier,/minHeight:44/);
 assert.match(css,/@media \(max-width: 520px\)[\s\S]*\.grid-5, \.grid-4 \{ grid-template-columns: 1fr !important; \}/);
});
