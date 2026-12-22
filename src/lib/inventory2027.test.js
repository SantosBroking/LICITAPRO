import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoInventoryLedger2027,LP2027_INVENTORY_PERSISTENCE as LEDGER_OFF} from './inventory_ledger2027.js';
import {createDemoReservations2027,LP2027_INVENTORY_PERSISTENCE as RES_OFF} from './reservations2027.js';
import {assignVehicleAtomic2027,buildInventory2027,vehicleDimensions2027} from './inventory2027.js';

const admin={role:'admin'}; const employee={role:'empleado'};

test('persistencia productiva de inventario permanece OFF',()=>{assert.equal(LEDGER_OFF,false);assert.equal(RES_OFF,false);});
test('empleado no escribe movimientos ni reservas',()=>{
 const ledger=createDemoInventoryLedger2027();
 const reservations=createDemoReservations2027();
 assert.throws(()=>ledger.append({kind:'fisico',sociedad:'BROKING',vehicleId:'v',reason:'x'},employee),/no autorizado/);
 assert.throws(()=>reservations.reserve({sociedad:'BROKING',vehicleId:'v',projectId:'p'},employee),/no autorizado/);
});
test('no hay inventario negativo y lo intercompañía solo se marca',()=>{
 const ledger=createDemoInventoryLedger2027([{id:'m1',kind:'fisico',sociedad:'BROKING',stockItemId:'s',qty:2}]);
 assert.throws(()=>ledger.append({kind:'fisico',sociedad:'BROKING',stockItemId:'s',qty:-3,reason:'salida'},admin),/negativo/);
 const m=ledger.append({kind:'comercial',sociedad:'BROKING',vehicleId:'v',originSociedad:'BROKING',destinationSociedad:'SATHRI',reason:'asignar'},admin);
 assert.equal(m.requiresIntercompany,true);
});
test('doble compromiso se bloquea indicando proyecto',()=>{
 const r=createDemoReservations2027();
 r.assign({sociedad:'BROKING',vehicleId:'v1',projectId:'P1'},admin);
 assert.throws(()=>r.reserve({sociedad:'BROKING',vehicleId:'v1',projectId:'P2'},admin),/P1/);
});
test('cantidad comprometida no supera disponible',()=>{
 const r=createDemoReservations2027([],{getAvailableQty:()=>5});
 r.reserve({sociedad:'BROKING',stockItemId:'s',qty:4,projectId:'P1'},admin);
 assert.throws(()=>r.assign({sociedad:'BROKING',stockItemId:'s',qty:2,projectId:'P2'},admin),/excede/);
});
test('asignación demo conserva vehicle.projectId como autoridad y registra trazas',()=>{
 const ledger=createDemoInventoryLedger2027(),reservations=createDemoReservations2027();
 const vehicle={id:'v',vin:'VIN-X',projectId:null};
 const out=assignVehicleAtomic2027({vehicle,projectId:'P1',sociedad:'BROKING',reservations,ledger,user:admin});
 assert.equal(vehicle.projectId,'P1');assert.equal(out.commitment.kind,'asignacion');assert.equal(out.movement.kind,'comercial');
});
test('legacy projectId sin movimiento se etiqueta, siete dimensiones separadas',()=>{
 const inv=buildInventory2027({vehicles:[{id:'v',vin:'VIN',projectId:'P1',ubicacion:'Agencia',statusEntrega:'Cobrada',statusDocs:'Completo'}],projects:[{id:'P1',name:'Proyecto'}]});
 assert.equal(inv.vehicles[0].assignmentTrace,'Asignación legacy sin movimiento');
 const d=vehicleDimensions2027({projectId:'P1',ubicacion:'Agencia',statusEntrega:'Cobrada',statusDocs:'Completo'},{isAdmin:true});
 assert.equal(d.entrega,'Entregado');assert.match(d.financiera,/Cobro/);assert.match(d.ubicacion,/declarada/);
});
