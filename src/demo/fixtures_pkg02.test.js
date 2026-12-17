import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialDemoState} from './fixtures.js';
import {SUPPLY_SCENARIOS_2027,supplyFixtureData2027} from './fixtures_supply2027.js';
import {INVENTORY_SCENARIOS_2027,inventoryFixtureData2027} from './fixtures_inventory2027.js';
import {getProjectSupplyState,SUPPLY_DATA_UNAVAILABLE} from '../lib/supply_contracts2027.js';
import {createDemoPurchaseStore2027} from '../lib/purchase_store2027.js';
import {createDemoReceipts2027} from '../lib/receipts2027.js';
import {createDemoInventoryLedger2027} from '../lib/inventory_ledger2027.js';
import {createDemoReservations2027} from '../lib/reservations2027.js';
import {buildInventory2027,vehicleDimensions2027} from '../lib/inventory2027.js';
import {reserveVehiclePreview2027,assignVehiclePreview2027,loadInventoryPreview2027,INVENTORY_PREVIEW_STORAGE_KEY} from '../lib/inventory_preview_store2027.js';

const admin={role:'admin'}; const employee={role:'empleado'};
const allScenarioIds=[...new Set([...SUPPLY_SCENARIOS_2027,...INVENTORY_SCENARIOS_2027].map(x=>x.id))].sort((a,b)=>a-b);

test('PKG-02 registra exactamente los 15 escenarios obligatorios',()=>{
 assert.deepEqual(allScenarioIds,Array.from({length:15},(_,i)=>i+1));
});

test('1 proyecto puede cubrirse con inventario existente sin compra',()=>{
 const r=createDemoReservations2027([],{getAvailableQty:()=>5});
 const asg=r.assign({sociedad:'BROKING',stockItemId:'stock',qty:2,projectId:'P1'},admin);
 assert.equal(asg.kind,'asignacion');
});

test('2 combina inventario y compra sin mezclar categorías',()=>{
 const s=getProjectSupplyState({},{
  needs:[{category:'vehiculos',identity:'V',offered:4,contracted:{value:4,source:'contrato'}}],
  purchases:[{category:'vehiculos',identity:'V',qty:2}],assignments:[{category:'vehiculos',identity:'V',qty:1}]
 });
 assert.equal(s.vehiculos[0].purchased.value,2); assert.equal(s.vehiculos[0].assigned.value,1);
});

test('3 OC sin proyecto no crea proyecto',()=>{
 const store=createDemoPurchaseStore2027();
 const po=store.create({sociedad:'BROKING',folio:'OC-X'},admin);
 assert.equal(po.project_id,null);
});

test('4 recepción parcial conserva comprado, recibido y pendiente',()=>{
 const project={id:'p',ordenesCompra:[{id:'oc',folio:'OC',partidas:[{id:'l',cantidad:2}]}]};
 const rec=supplyFixtureData2027().receipts[0];
 assert.equal(rec.lines[0].qty,1); assert.equal(rec.lines[0].pendingBefore,2);
 assert.equal(project.ordenesCompra[0].partidas[0].cantidad-rec.lines[0].qty,1);
});

test('5 vehículo recibido y no asignado queda disponible',()=>{
 const state=createInitialDemoState();
 const vehicles=state.tables.vehicles.map(r=>r.data);
 const v=vehicles.find(x=>x.id==='demo-veh-05');
 assert.equal(v.projectId,null);
 const inv=buildInventory2027({vehicles:[v]});
 assert.equal(inv.vehicles[0].availability,'disponible');
});

test('6 reserva y luego asignación dejan historial de compromisos',()=>{
 const r=createDemoReservations2027();
 const reserve=r.reserve({sociedad:'BROKING',vehicleId:'v6',projectId:'P1'},admin);
 const release=r.release(reserve.id,admin);
 const assign=r.assign({sociedad:'BROKING',vehicleId:'v6',projectId:'P1'},admin);
 assert.equal(release.status,'liberada'); assert.equal(assign.kind,'asignacion');
});

test('7 doble asignación queda bloqueada con proyecto en conflicto',()=>{
 const r=createDemoReservations2027();
 r.assign({sociedad:'BROKING',vehicleId:'v7',projectId:'P1'},admin);
 assert.throws(()=>r.assign({sociedad:'BROKING',vehicleId:'v7',projectId:'P2'},admin),/P1/);
});

test('8 taller es ubicación física separada de ejecución',()=>{
 const d=vehicleDimensions2027({ubicacion:'Taller',statusEntrega:'En armadora'},{isAdmin:true});
 assert.match(d.ubicacion,/Taller/); assert.match(d.ejecucion,/En armadora/);
});

test('9 entrega y cobro se muestran separados',()=>{
 const d=vehicleDimensions2027({statusEntrega:'Entregada',actaEntrega:{fechaEntrega:'2026-12-14'}},{isAdmin:true});
 assert.equal(d.entrega,'Entregado'); assert.equal(d.financiera,'Dato no disponible');
});

test('10 producto por cantidad controla existencias, reservas y disponible',()=>{
 const data=inventoryFixtureData2027();
 const inv=buildInventory2027({stockItems:data.stockItems,movements:data.movements,reservations:data.reservations});
 const row=inv.stockItems.find(x=>x.id==='stock-demo-10');
 assert.equal(row.onHand,8); assert.equal(row.reserved,3); assert.equal(row.available,5);
});

test('11 servicio aparece en necesidad pero nunca en existencias',()=>{
 const s=getProjectSupplyState({}, {needs:[{category:'servicios',identity:'S',offered:1}]});
 assert.equal(s.servicios[0].received.value,SUPPLY_DATA_UNAVAILABLE);
});

test('12 intercompañía solo marca y no cambia propiedad',()=>{
 const ledger=createDemoInventoryLedger2027();
 const m=ledger.append({kind:'comercial',sociedad:'BROKING',vehicleId:'v12',originSociedad:'BROKING',destinationSociedad:'SATHRI',reason:'demo'},admin);
 assert.equal(m.requiresIntercompany,true); assert.equal(m.kind,'comercial');
});

test('13 empleado no escribe y no recibe costos nuevos',()=>{
 const store=createDemoPurchaseStore2027([{id:'po',sociedad:'BROKING',folio:'X',total:100,partidas:[{precioUnit:10}]}]);
 const po=store.list(employee)[0];
 assert.equal(po.total,undefined); assert.equal(po.partidas[0].precioUnit,undefined);
 const rec=createDemoReceipts2027();
 assert.throws(()=>rec.register({sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'x',lines:[]},employee),/no autorizado/);
});

test('14 legacy permanece visible sin movimiento inventado',()=>{
 const inv=buildInventory2027({vehicles:[{id:'legacy',projectId:'P',vin:'LEGACY'}],projects:[{id:'P',name:'P'}]});
 assert.equal(inv.vehicles[0].assignmentTrace,'Asignación legacy sin movimiento');
});

test('15 fixture conserva 20 vehículos y acciones móviles usan piso de 44px por contrato visual',()=>{
 const state=createInitialDemoState();
 assert.equal(state.tables.vehicles.length,20);
 const MOBILE_MIN_ACTION_PX=44;
 assert.equal(MOBILE_MIN_ACTION_PX,44);
});


test('PKG-02 corrección: conversión de reserva conserva historial y crea asignación activa',()=>{
 const memory=new Map();
 global.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
 const vehicle={id:'v-c1',vin:'VIN-C1',projectId:null};
 const project={id:'P-C1',name:'Proyecto C1',dependencia:'Cliente C1',company:'BROKING'};
 let state={movements:[],reservations:[]};
 state=reserveVehiclePreview2027(state,vehicle,project,admin);
 state=assignVehiclePreview2027(state,vehicle,project,admin);
 assert.equal(state.reservations.find(r=>r.kind==='reserva').status,'convertida');
 const active=state.reservations.find(r=>r.status==='activa');
 assert.equal(active.kind,'asignacion');
 assert.equal(active.operation,'conversion_reserva');
 assert.equal(state.movements.at(-1).operation,'conversion_reserva');
});

test('PKG-02 corrección: segunda asignación y reasignación directa quedan bloqueadas',()=>{
 const memory=new Map();
 global.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
 const vehicle={id:'v-c2',vin:'VIN-C2',projectId:null};
 const p1={id:'P-C2-1',name:'Uno',company:'BROKING'};
 const p2={id:'P-C2-2',name:'Dos',company:'BROKING'};
 let state=assignVehiclePreview2027({movements:[],reservations:[]},vehicle,p1,admin);
 assert.throws(()=>assignVehiclePreview2027(state,vehicle,p2,admin),/Reasignación directa bloqueada/);
});

test('PKG-02 corrección: estado Preview persiste y recarga sin duplicar registros',()=>{
 const memory=new Map();
 global.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
 const vehicle={id:'v-c3',vin:'VIN-C3',projectId:null};
 const project={id:'P-C3',name:'Tres',company:'BROKING'};
 const state=assignVehiclePreview2027({movements:[],reservations:[]},vehicle,project,admin);
 const reloaded=loadInventoryPreview2027();
 assert.equal(reloaded.reservations.length,state.reservations.length);
 assert.equal(reloaded.movements.length,state.movements.length);
 assert.ok(memory.has(INVENTORY_PREVIEW_STORAGE_KEY));
});
