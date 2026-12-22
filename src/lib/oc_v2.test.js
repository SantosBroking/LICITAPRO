import test from 'node:test';
import assert from 'node:assert/strict';
import {ocPriceV2,ocAmountsV2,transitionOCV2,validateOCSaveV2} from './oc_v2.js';
import {estadoOperativoOC,estadoExpedienteOC} from './oc_estado.js';
import {purchaseOrderTotals2027} from './financial_rules2027.js';
const s={id:'demo-santiago',role:'admin',name:'Santiago'};
const draft={id:'oc',ocStateV2:'borrador',createdByV2:s.id,ocHistoryV2:[],partidas:[{precioUnit:620900,cantidad:1,ivaBasis:'incluye_iva'}]};
test('B4 Hilux IVA incluido no suma 16% nuevamente',()=>{
 assert.deepEqual(ocPriceV2(620900,1,'incluye_iva'),{subtotal:535258.62,iva:85641.38,total:620900});
 assert.deepEqual(ocPriceV2(100,2,'mas_iva'),{subtotal:200,iva:32,total:232});
 assert.equal(ocAmountsV2({partidas:[{precioUnit:620900,cantidad:1}]}).known,false);
 assert.equal(purchaseOrderTotals2027([{...draft,ocStateV2:'confirmada'}]).total,620900);
 assert.equal(purchaseOrderTotals2027([{...draft,ocStateV2:'cancelada'}]).total,0);
});
test('B4 source OC overrides conflicting Inbox and immutable transitions',()=>{
 let p={ordenesCompra:[draft]};
 const q=transitionOCV2(p,'oc','firma',s);assert.equal(validateOCSaveV2(p,q,s).ok,true);
 assert.equal(estadoOperativoOC(q.ordenesCompra[0],{inboxItems:[{status:'aprobado',data:{ocId:'oc'}}]}),'en_firma');
 assert.throws(()=>transitionOCV2(q,'oc','confirmada',s));
 const c=transitionOCV2(q,'oc','confirmada',s,{signedDocument:{url:'demo/file.pdf',name:'file.pdf'}});
 assert.equal(validateOCSaveV2(q,c,s).ok,true);
 assert.equal(estadoExpedienteOC(c.ordenesCompra[0]),'Pendiente');
 assert.equal(validateOCSaveV2(c,{ordenesCompra:[]},s).ok,false);
 const e=transitionOCV2(c,'oc','en_expediente',s);
 assert.equal(estadoExpedienteOC(e.ordenesCompra[0]),'En expediente');
 assert.throws(()=>transitionOCV2(e,'oc','cancelada',s));
 const x=transitionOCV2(e,'oc','cancelada',s,{reason:'Cancelación demo'});
 assert.equal(x.ordenesCompra[0].signedDocumentV2.name,'file.pdf');
});

test('B4 substitution is reciprocal and rejects forged history',()=>{
 const other={...draft,id:'replacement',createdByV2:'demo-luis-eduardo'};
 const p=transitionOCV2({ordenesCompra:[draft,other]},'oc','firma',s);
 const q=transitionOCV2(p,'oc','sustituida',s,{reason:'Reemplazo',replacementId:other.id});
 assert.equal(q.ordenesCompra[0].sustituida_por,'replacement');assert.equal(q.ordenesCompra[1].sustituye,'oc');assert.equal(validateOCSaveV2(p,q,s).ok,true);
 const forged=structuredClone(q);delete forged.ordenesCompra[1].sustituye;assert.equal(validateOCSaveV2(p,forged,s).ok,false);
});

import {ocComparisonV2,ocReviewRowsV2,ocSigningRowsV2} from './oc_v2.js';
import {selectUserDecisions,buildWorkQueue2027} from './attention2027.js';
test('B4 same record drives all approval surfaces; no double-count for stale Inbox',()=>{
 const p=transitionOCV2({id:'p',name:'Demo',montoEstimado:700000,ordenesCompra:[draft]},'oc','firma',s);
 const stale={id:'stale',project_id:'p',type:'firma_documento',status:'aprobado',data:{ocId:'oc',accionSolicitada:'firmar'}};
 assert.equal(ocSigningRowsV2([p]).length,1);
 assert.equal(selectUserDecisions([stale],s,[p]).filter(x=>x.source.type==='oc').length,1);
 assert.equal(buildWorkQueue2027({projects:[p],inboxItems:[stale],user:s}).items.filter(x=>x.source.type==='oc').length,1);
 const q=transitionOCV2(p,'oc','confirmada',s,{signedDocument:{url:'demo/test.pdf',name:'test.pdf'}});
 assert.equal(ocSigningRowsV2([q]).length,0);assert.equal(selectUserDecisions([stale],s,[q]).length,0);assert.equal(buildWorkQueue2027({projects:[q],inboxItems:[stale],user:s}).items.filter(x=>x.source.type==='oc').length,0);
 assert.deepEqual(ocComparisonV2(q),{amount:700000,total:620900,difference:79100,pending:false});
 assert.equal(ocReviewRowsV2([q])[0].price,620900);
});

import {editOCDraftV2} from './oc_v2.js';
test('B4 creator edits draft; frozen order and signed legacy evidence cannot be modified',()=>{
 const p={ordenesCompra:[draft],firmas:[{id:'old',tipo:'oc',archivoFirmado:{url:'old.pdf'}}]};
 const n=editOCDraftV2(p,'oc',s,[{...draft.partidas[0],cantidad:2}],'Demo proveedor');
 assert.equal(n.ordenesCompra[0].partidas[0].total,1241800);assert.equal(validateOCSaveV2(p,n,s).ok,true);
 assert.throws(()=>editOCDraftV2(p,'oc',{...s,id:'other'},draft.partidas));
 assert.throws(()=>editOCDraftV2(transitionOCV2(p,'oc','firma',s),'oc',s,draft.partidas));
 assert.equal(validateOCSaveV2(p,{...p,firmas:[]},s).ok,false);
});
