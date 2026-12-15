import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoPurchaseStore2027,LP2027_SUPPLY_PERSISTENCE as PO_OFF} from './purchase_store2027.js';
import {createDemoReceipts2027,LP2027_SUPPLY_PERSISTENCE as R_OFF} from './receipts2027.js';
import {supplyRows2027,PURCHASE_REQUEST_MODEL_STATUS} from './supply2027.js';

const admin={role:'admin',name:'Santiago'};
const employee={role:'empleado',name:'Eduardo'};

test('persistencia productiva de abastecimiento permanece OFF',()=>{
 assert.equal(PO_OFF,false);assert.equal(R_OFF,false);
});

test('empleado no crea OC sin proyecto y no recibe costos',()=>{
 const store=createDemoPurchaseStore2027([{id:'x',sociedad:'BROKING',folio:'OC-X',subtotal:10,iva:2,total:12,partidas:[{cantidad:1,precioUnit:10}]}]);
 assert.throws(()=>store.create({sociedad:'BROKING',folio:'OC-Y'},employee),/no autorizado/);
 const row=store.list(employee)[0];
 assert.equal(row.total,undefined);assert.equal(row.partidas[0].precioUnit,undefined);
 assert.equal(store.list(admin)[0].total,12);
});

test('recepciones son append-only en API demo: duplicado, VIN y sobre-recepción',()=>{
 const store=createDemoReceipts2027();
 const first=store.register({sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'a',lines:[{qty:1,vin:'VIN-A',pendingBefore:1}]},admin);
 assert.equal(first.lines[0].incident,false);
 assert.throws(()=>store.register({sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'a',lines:[]},admin),/duplicada/);
 assert.throws(()=>store.register({sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'b',lines:[{qty:1,vin:'VIN-A'}]},admin),/VIN/);
 const over=store.register({sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'c',lines:[{qty:3,pendingBefore:1}]},admin);
 assert.equal(over.lines[0].incident,true);
 const correction=store.correct(first.id,{sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'d',lines:[{qty:-1,vin:'VIN-A'}]},admin);
 assert.equal(correction.kind,'correction');
 assert.throws(()=>store.register({sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'e',lines:[]},employee),/no autorizado/);
});

test('centro de abastecimiento calcula comprado/recibido/pendiente sin crear solicitud de compra',()=>{
 const p={id:'p',name:'Proyecto',company:'BROKING',ordenesCompra:[{id:'oc',folio:'OC-1',estadoOperativo:'emitida',partidas:[{cantidad:2}]}]};
 const rows=supplyRows2027([p],[],[{originProjectId:'p',originOcId:'oc',lines:[{qty:1}]}]);
 assert.equal(rows[0].purchased,2);assert.equal(rows[0].received,1);assert.equal(rows[0].pending,1);
 assert.match(PURCHASE_REQUEST_MODEL_STATUS,/no existe/);
});


test('correcciones no exponen recibido negativo y marcan incidencia si exceden lo recibido',()=>{
 const p={id:'p',name:'Proyecto',company:'BROKING',ordenesCompra:[{id:'oc',folio:'OC-NEG',partidas:[{id:'l',cantidad:1}]}]};
 const rs=[
  {originProjectId:'p',originOcId:'oc',lines:[{qty:1}]},
  {originProjectId:'p',originOcId:'oc',movementKind:'correction',correctsReceiptId:'r1',lines:[{qty:-1}]},
  {originProjectId:'p',originOcId:'oc',movementKind:'correction',correctsReceiptId:'r2',lines:[{qty:-1}]},
 ];
 const row=supplyRows2027([p],[],rs)[0];
 assert.equal(row.received,0);
 assert.equal(row.receivedNet,-1);
 assert.equal(row.pending,1);
 assert.equal(row.incidents,1);
});
