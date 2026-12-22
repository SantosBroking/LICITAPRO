// LP-2027-PKG-02 — fixtures DEV-005. Todo ficticio.
export const SUPPLY_SCENARIOS_2027=[
 {id:2,title:'Proyecto cubierto en parte con inventario y compra',front:'005+006'},
 {id:3,title:'Compra para inventario sin proyecto',front:'005'},
 {id:4,title:'OC con recepción parcial',front:'005'},
 {id:5,title:'Vehículo recibido y no asignado',front:'005+006'},
 {id:11,title:'Servicio que no genera inventario',front:'005+006'},
 {id:13,title:'Intento de acceso no autorizado a costos',front:'005+006'},
 {id:14,title:'Compatibilidad con registros legacy',front:'005+006'},
 {id:15,title:'iPhone',front:'005+006'},
];

export function supplyFixtureData2027(){
 return {
  standalonePurchaseOrders:[
   {id:'po-demo-standalone-1',sociedad:'BROKING',project_id:null,folio:'OC-SIN-PROY-001',fecha:'2026-12-14',status:'borrador',proveedor_nombre:'Proveedor Inventario Demo',
    partidas:[{id:'standalone-line-1',cantidad:2,vehiculo:'Vehículo inventario',precioUnit:300000}]}
  ],
  receipts:[
   {id:'rec-demo-partial',sociedad:'SATHRI',originKind:'project_oc',originProjectId:'demo-oc-01',originOcId:'demo-oc-old',idempotencyKey:'shipment-demo-4',
    receivedAt:'2026-12-14T10:00:00Z',location:'Patio SATHRI',evidenceRef:'demo://storage/evidencia-recepcion-4.pdf',lines:[{lineRef:'demo-line-4',concept:'Unidad demo',qty:1,pendingBefore:2,vin:'DEMO-RECEIVED-PKG02'}]},
   {id:'rec-demo-stock',sociedad:'BROKING',originKind:'without_oc',idempotencyKey:'shipment-demo-5',receivedAt:'2026-12-14T10:05:00Z',location:'Patio BROKING',
    evidenceRef:'demo://storage/evidencia-recepcion-5.jpg',lines:[{lineRef:'stock-10',concept:'Roll bar demo',qty:10,pendingBefore:10}]}
  ],
  needs:[
   {projectId:'demo-broking-01',category:'vehiculos',identity:'BRO-COT-01-P1',offered:4,contracted:null},
   {projectId:'demo-broking-01',category:'servicios',identity:'SERV-DEMO-1',offered:1,contracted:null},
  ],
 };
}

export function applySupplyFixtures2027(ctx){
 const {projects}=ctx; const data=supplyFixtureData2027();
 const oc=projects.find(p=>p.id==='demo-oc-01');
 if(oc){
   const existing=(oc.ordenesCompra||[]).find(x=>x.id==='demo-oc-old');
   if(existing&&!(existing.partidas||[]).length) existing.partidas=[{id:'demo-line-4',cantidad:2,vehiculo:'Unidad demo',precioUnit:250000}];
   oc.__pkg02Supply={receipts:data.receipts.filter(r=>r.originProjectId===oc.id)};
 }
 const broking=projects.find(p=>p.id==='demo-broking-01');
 if(broking) broking.__pkg02Supply={
   needs:data.needs.filter(n=>n.projectId===broking.id),
   purchases:[{category:'vehiculos',identity:'BRO-COT-01-P1',qty:2}],
   receipts:[{category:'vehiculos',identity:'BRO-COT-01-P1',qty:1}],
   assignments:[{category:'vehiculos',identity:'BRO-COT-01-P1',qty:1}],
   deliveries:[]
 };
 return ctx;
}
