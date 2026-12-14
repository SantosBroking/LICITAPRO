// LP-2027-PKG-02 — fixtures DEV-006. Todo ficticio.
export const INVENTORY_SCENARIOS_2027=[
 {id:1,title:'Proyecto cubierto totalmente con inventario existente',front:'006'},
 {id:2,title:'Proyecto cubierto en parte con inventario y compra',front:'005+006'},
 {id:5,title:'Vehículo recibido y no asignado',front:'005+006'},
 {id:6,title:'Vehículo reservado y después asignado',front:'006'},
 {id:7,title:'Intento de doble asignación',front:'006'},
 {id:8,title:'Vehículo en taller de equipamiento',front:'006'},
 {id:9,title:'Vehículo entregado pendiente de cobro',front:'006'},
 {id:10,title:'Producto controlado por cantidades',front:'006'},
 {id:12,title:'Operación entre dos sociedades',front:'006'},
 {id:13,title:'Intento de acceso no autorizado a costos',front:'005+006'},
 {id:14,title:'Compatibilidad con registros legacy',front:'005+006'},
 {id:15,title:'iPhone',front:'005+006'},
];

export function inventoryFixtureData2027(){
 return {
  stockItems:[
   {id:'stock-demo-10',catalogId:'02-006',description:'Roll bar demo',unit:'pieza',sociedad:'BROKING',cost:8300},
   {id:'stock-demo-2',catalogId:'01-003',description:'Vinil demo',unit:'kit',sociedad:'SATHRI',cost:6500},
  ],
  movements:[
   {id:'mov-demo-10-in',kind:'fisico',sociedad:'BROKING',stockItemId:'stock-demo-10',qty:10,destinationRef:'Patio BROKING',reason:'Recepción ficticia',referenceKind:'receipt',referenceId:'rec-demo-10'},
   {id:'mov-demo-10-out',kind:'fisico',sociedad:'BROKING',stockItemId:'stock-demo-10',qty:-2,originRef:'Patio BROKING',destinationRef:'Taller',reason:'Envío a taller',referenceKind:'manual',referenceId:'manual-8'},
   {id:'mov-demo-v8',kind:'fisico',sociedad:'BROKING',vehicleId:'demo-veh-01',vin:'DEMO-VIN-01',originRef:'Agencia',destinationRef:'Taller',reason:'Equipamiento',referenceKind:'manual',referenceId:'manual-8'},
   {id:'mov-demo-inter',kind:'comercial',sociedad:'BROKING',vehicleId:'demo-veh-02',vin:'DEMO-VIN-02',originSociedad:'BROKING',destinationSociedad:'SATHRI',projectId:'demo-sathri-01',reason:'Escenario intercompañía ficticio',requiresIntercompany:true},
  ],
  reservations:[
   {id:'res-demo-6',kind:'reserva',status:'liberada',sociedad:'BROKING',vehicleId:'demo-veh-03',vin:'DEMO-VIN-03',projectId:'demo-broking-01',reason:'Reserva inicial'},
   {id:'asg-demo-6',kind:'asignacion',status:'activa',sociedad:'BROKING',vehicleId:'demo-veh-03',vin:'DEMO-VIN-03',projectId:'demo-broking-01',reason:'Asignación posterior'},
   {id:'res-stock-10',kind:'reserva',status:'activa',sociedad:'BROKING',stockItemId:'stock-demo-10',qty:3,projectId:'demo-broking-01',reason:'Reserva cantidad'},
  ],
 };
}

export function applyInventoryFixtures2027(ctx){
 const {vehicles,projects,helpers}=ctx; const {isoDay}=helpers||{};
 let received=vehicles.find(v=>v.id==='demo-inv-received-1');
 if(!received){
  received={id:'demo-inv-received-1',projectId:null,vin:'DEMO-RECEIVED-001',marca:'Marca Demo',modelo:'Recibido',version:'2027',ano:2027,color:'Blanco',statusEntrega:'En agencia/planta',statusDocs:'Pendiente',ubicacion:'Patio BROKING',precioTotal:345000,notas:'Escenario 5 — recibido sin asignar'};
  vehicles.push(received);
 }
 const delivered=vehicles.find(v=>v.id==='demo-veh-04');
 if(delivered){delivered.statusEntrega='Entregada';delivered.actaEntrega={fechaEntrega:isoDay?-1&&isoDay(-1):'2026-12-13'};delivered.facturaGobierno=null;}
 const workshop=vehicles.find(v=>v.id==='demo-veh-01'); if(workshop)workshop.ubicacion='Taller';
 const p=projects.find(x=>x.id==='demo-broking-01'); if(p)p.__pkg02InventoryScenario=true;
 return ctx;
}
