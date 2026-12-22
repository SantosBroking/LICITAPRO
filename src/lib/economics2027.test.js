import test from 'node:test';
import assert from 'node:assert/strict';
import {getProjectEconomics2027,economicsExecutive2027} from './economics2027.js';
import {economicsFixtureData2027} from '../demo/fixtures_economics2027.js';

const admin={role:'admin'},employee={role:'empleado'};
test('DEV-008 empleado recibe null',()=>{
 assert.equal(getProjectEconomics2027({id:'x'},{},employee),null);
});
test('DEV-008 cinco capas separadas y nulos no son cero',()=>{
 const f=economicsFixtureData2027(),p=f.projects[0];
 const e=getProjectEconomics2027(p,{snapshotCalc:f.snapshotCalc,snapshotAsOf:'2026-12-15',vehicles:f.vehicles,documents:{}},admin);
 assert.deepEqual(Object.keys(e).slice(0,5),['A','B','C','D','E']);
 assert.equal(e.A.venta_contratada.value,null);
 assert.equal(e.B.total_comprometido.value,232);
 assert.deepEqual(e.B.total_comprometido.breakdown,{subtotal:200,iva:32,total:232});
 assert.equal(e.C.costos_reales.value,232);
 assert.equal(e.C.costos_reales.breakdown.subtotal,200);
 assert.match(e.labels[0],/Santiago \+ Mau/);
});
test('DEV-008 proyecto sin OC no presenta comprometido como cero',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[1],{snapshotCalc:f.snapshotCalc},admin);
 assert.equal(e.B.total_comprometido.value,null);
 assert.match(e.B.total_comprometido.note,/No hay órdenes/);
});
test('DEV-008 cobrado sin monto conserva cobranza no disponible',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[3],{snapshotCalc:f.snapshotCalc},admin);
 assert.equal(e.D.cobranza_real.value,null);
 assert.match(e.D.cobranza_real.note,/no monto/);
});
test('DEV-008 ejecutivo no mezcla utilidad con flujo',()=>{
 const f=economicsFixtureData2027(),e=getProjectEconomics2027(f.projects[0],{snapshotCalc:f.snapshotCalc,flowProjection:f.flowProjection},admin);
 const x=economicsExecutive2027(e);
 assert.notEqual(x.margenProyectado,x.flujo);
 assert.match(x.flujo.note,/Proyección/);
});


test('P03-06 lectura Economía por permiso explícito sin escritura',()=>{
 const f=economicsFixtureData2027(),p=f.projects[0];
 const reader={role:'empleado',permissions:{economics_read:true}};
 const e=getProjectEconomics2027(p,{snapshotCalc:f.snapshotCalc,vehicles:f.vehicles,documents:{}},reader);
 assert.ok(e);
});


test('P03-06 finanzas estructuradas alimentan contrato cobranza pagos CxC capital y fondeo',()=>{
 const p={
  id:'finance-structured',status:'contrato',cotizacion:{},ordenesCompra:[],
  finance2027:{
   contractValue:{subtotal:1000,capturedBy:'Santiago',validatedBy:'Mau'},
   cashEvents:[
    {id:'c1',type:'cobro',estimatedSubtotal:1000,estimatedDate:'2027-01-10',realSubtotal:400,realDate:'2027-01-12',status:'parcial'},
    {id:'p1',type:'pago',estimatedSubtotal:300,estimatedDate:'2027-01-05',realSubtotal:200,realDate:'2027-01-06',status:'parcial'}
   ],
   indirectCosts:[{id:'i1',concept:'Logística',subtotal:50}],
   funding:[{id:'f1',fundingSource:'Línea real',principal:500,financialCostReal:25}],
   inventoryHistoricalCost:100,
   otherDisbursements:[{id:'o1',concept:'Otro',subtotal:20}]
  }
 };
 const e=getProjectEconomics2027(p,{snapshotCalc:{ventaTotal:1160,ventaSIVA:1000,costoTotalCIVA:0,margen:0,margenNeto:0}},admin);
 assert.deepEqual(e.A.venta_contratada.breakdown,{subtotal:1000,iva:160,total:1160});
 assert.deepEqual(e.D.cobranza_real.breakdown,{subtotal:400,iva:64,total:464});
 assert.deepEqual(e.D.pagos_reales.breakdown,{subtotal:200,iva:32,total:232});
 assert.equal(e.D.cuentas_por_cobrar.value,600);
 assert.equal(e.D.cuentas_por_pagar.value,null);
 assert.equal(e.D.saldo_pagos_programados.value,100);
 assert.equal(e.C.gastos_indirectos.breakdown.subtotal,50);
 assert.equal(e.E.capital.value,0);
 assert.equal(e.E.posicion_neta_capital.value,-80);
 assert.equal(e.E.financiamiento.value,500);
 assert.equal(e.E.costo_financiero_real.value,25);
 assert.equal(e.E.rentabilidad_capital.value,null);
});

test('P03-06 pantalla Economía expone captura estructurada solo mediante editor dedicado',async()=>{
 const fs=await import('node:fs');
 const src=fs.readFileSync(new URL('../views/FinanceEditor2027.js',import.meta.url),'utf8');
 assert.match(src,/Captura financiera · Preview/);
 assert.match(src,/Cobros y pagos/);
 assert.match(src,/Gastos indirectos asignados/);
 assert.match(src,/Inventario previo · costo histórico/);
 assert.match(src,/Fondeo/);
 assert.match(src,/canWriteEconomics2027/);
});


test('cotización vigente prevalece como precio de venta y techo no entra a fórmulas',()=>{
 const p={
  id:'offer-primary',cotizacion:{},ordenesCompra:[],
  finance2027:{
   ceilingValue:{subtotal:1200},
   offerValue:{subtotal:900},
   contractValue:null
  }
 };
 const e=getProjectEconomics2027(p,{snapshotCalc:{ventaTotal:1160,ventaSIVA:1000,costoTotalCIVA:500,margen:50,margenNeto:40}},admin);
 assert.equal(e.A.venta_proyectada.value,1160);
 assert.equal(e.A.venta_sin_iva.value,1000);
 assert.equal(e.A.techo_referencia.breakdown.subtotal,1200);
 assert.equal(e.A.venta_contratada.value,null);
});


test('editor muestra precio de oferta de cotización como solo lectura cuando existe',async()=>{
 const fs=await import('node:fs');
 const src=fs.readFileSync(new URL('../views/FinanceEditor2027.js',import.meta.url),'utf8');
 assert.match(src,/Precio de venta \/ oferta · desde cotización/);
 assert.match(src,/readOnly:true/);
 assert.match(src,/se actualiza automáticamente al cambiar partidas\/equipo\/servicios/);
});


test('economía avanzada calcula utilidad real margen y ROIC con reglas aprobadas',()=>{
 const p={
  id:'advanced-real',cotizacion:{},status:'contrato',
  ordenesCompra:[{ocStateV2:'confirmada',folio:'OC-1',partidas:[{cantidad:1,precioUnit:1000,ivaBasis:'mas_iva'}]}],
  finance2027:{
   cashEvents:[
    {id:'p1',type:'pago',realSubtotal:2000,realDate:'2027-01-01'},
    {id:'c1',type:'cobro',realSubtotal:1500,realDate:'2027-01-11'}
   ],
   indirectCosts:[{id:'d1',subtotal:100}],
   returnEvents:[{id:'r1',subtotal:200,effectiveDate:'2027-01-04'}],
   bondEvents:[{id:'b1',subtotal:50,issuedDate:'2027-01-05'}],
   intercompany:[
    {id:'ic1',direction:'cost',subtotal:40,realDate:'2027-01-06'},
    {id:'ic2',direction:'income',subtotal:100,realDate:'2027-01-07'}
   ],
   funding:[{id:'f1',fundingSource:'Fuente real',principal:500,financialCostReal:20}],
   inventoryHistoricalCost:100,
   inventoryAssignedDate:'2027-01-01',
   inventoryCostReconciled:true,
   financialCloseConfirmed:true,
   financialCloseDate:'2027-01-11',
   otherDisbursements:[{id:'o1',subtotal:50,realDate:'2027-01-02'}]
  }
 };
 const e=getProjectEconomics2027(p,{},admin);
 assert.equal(e.C.costo_facturero.value,8);
 assert.equal(e.C.utilidad_real.value,82);
 assert.equal(e.C.utilidad_final.value,82);
 assert.equal(e.C.margen_actualizado.value,82/1600);
 assert.equal(e.C.margen_final.value,82/1600);
 assert.equal(e.E.capital.value,650);
 assert.equal(e.E.capital_maximo_expuesto.value,2150);
 assert.equal(e.E.rentabilidad_capital.value,82/2150);
 assert.equal(e.E.rentabilidad_capital_anualizada.value,null);
 assert.match(e.E.rentabilidad_capital_anualizada.note,/Periodo mínimo para anualización pendiente de validación Santiago \+ Mau/);
 assert.match(e.C.intercompany_costo.note,/elimina en consolidado/);
});

test('intercompañía siempre queda marcada para eliminación en consolidado',async()=>{
 const {normalizeFinance2027}=await import('./finance_model2027.js');
 const f=normalizeFinance2027({intercompany:[{id:'x',direction:'cost',subtotal:1,eliminateInConsolidation:false}]});
 assert.equal(f.intercompany[0].eliminateInConsolidation,true);
});

test('B4 historical OC is not a zero or estimated cost: suppress dependent economic metrics',()=>{
 const e=getProjectEconomics2027({id:'unconfirmed',ordenesCompra:[{id:'historical',partidas:[{cantidad:1,precioUnit:620900}]}],finance2027:{cashEvents:[{type:'cobro',realSubtotal:900000,realDate:'2027-01-01'}]}},{},admin);
 assert.equal(e.B.total_comprometido.value,null);assert.equal(e.B.ordenes[0].total,null);assert.equal(e.C.utilidad_real.value,null);assert.equal(e.D.cuentas_por_pagar.value,null);
});
