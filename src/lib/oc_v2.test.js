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
