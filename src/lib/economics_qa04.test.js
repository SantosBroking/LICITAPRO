import test from 'node:test';
import assert from 'node:assert/strict';
import {getProjectEconomics2027} from './economics2027.js';
const admin={role:'admin'};
const econ=p=>getProjectEconomics2027(p,{},admin);

test('QA-D1 inventario previo entra al costo económico',()=>{
 const e=econ({id:'inv',ordenesCompra:[],finance2027:{
  inventoryHistoricalCost:600,inventoryAssignedDate:'2027-01-01',
  cashEvents:[{type:'cobro',realSubtotal:1000,realDate:'2027-02-10'}]
 }});
 assert.equal(e.C.inventario_asignado.breakdown.subtotal,600);
 assert.equal(e.C.utilidad_real.value,400);
 assert.equal(e.C.margen_actualizado.value,0.4);
 assert.equal(e.C.utilidad_final.value,null);
});

test('QA-D1 inventario más OC sin reconciliación bloquea resultado',()=>{
 const e=econ({id:'inv-conflict',ordenesCompra:[{ocStateV2:'confirmada',folio:'OC-1',partidas:[{cantidad:1,precioUnit:600,ivaBasis:'mas_iva'}]}],finance2027:{
  inventoryHistoricalCost:600,inventoryAssignedDate:'2027-01-01',
  cashEvents:[{type:'cobro',realSubtotal:1000,realDate:'2027-02-10'}]
 }});
 assert.equal(e.C.costos_reales.value,null);
 assert.equal(e.C.utilidad_real.value,null);
 assert.match(e.C.utilidad_real.note,/reconciliar inventario/i);
});

test('QA-D2 utilidad final exige cierre financiero explícito',()=>{
 const base={id:'close',ordenesCompra:[{ocStateV2:'confirmada',folio:'OC-1',partidas:[{cantidad:1,precioUnit:800,ivaBasis:'mas_iva'}]}],finance2027:{
  cashEvents:[{type:'cobro',realSubtotal:1000,realDate:'2027-02-10'}]
 }};
 const open=econ(base);
 assert.equal(open.C.utilidad_real.value,200);
 assert.match(open.C.utilidad_real.note,/PARCIAL/);
 assert.equal(open.C.utilidad_final.value,null);
 assert.equal(open.E.rentabilidad_capital.value,null);
 const closed=econ({...base,finance2027:{...base.finance2027,financialCloseConfirmed:true,financialCloseDate:'2027-02-10'}});
 assert.equal(closed.C.utilidad_final.value,200);
});

test('QA-D4 ROIC usa capital máximo y promedio positivo',()=>{
 const e=econ({id:'roic',ordenesCompra:[{ocStateV2:'confirmada',id:'oc1',folio:'OC-1',partidas:[{cantidad:1,precioUnit:800,ivaBasis:'mas_iva'}]}],finance2027:{
  financialCloseConfirmed:true,financialCloseDate:'2027-02-10',
  cashEvents:[
   {type:'pago',realSubtotal:800,realDate:'2027-01-01',obligationRef:'oc1'},
   {type:'cobro',realSubtotal:1000,realDate:'2027-02-10'}
  ]
 }});
 assert.equal(e.E.posicion_neta_capital.value,-200);
 assert.equal(e.E.capital.value,0);
 assert.equal(e.E.capital_maximo_expuesto.value,800);
 assert.equal(e.E.rentabilidad_capital.value,0.25);
 assert.equal(e.E.capital_promedio.value,800);
 // QA-04A / QA-D4b: anualizado pendiente de decisión; se conserva la base.
 assert.equal(e.E.rentabilidad_capital_anualizada.value,null);
 assert.match(e.E.rentabilidad_capital_anualizada.note,/pendiente de validación Santiago \+ Mau/);
 assert.deepEqual(e.E.rentabilidad_capital_anualizada.basis,{capitalAverageSubtotal:800,capitalAverageDays:40,finalProfitAvailable:true});
});

test('QA-D4b ROIC anualizado de periodo corto tampoco se muestra (sin umbral aprobado)',()=>{
 const e=econ({id:'short',ordenesCompra:[{ocStateV2:'confirmada',id:'oc1',partidas:[{cantidad:1,precioUnit:800,ivaBasis:'mas_iva'}]}],finance2027:{
  financialCloseConfirmed:true,financialCloseDate:'2027-01-11',
  cashEvents:[
   {type:'pago',realSubtotal:800,realDate:'2027-01-01',obligationRef:'oc1'},
   {type:'cobro',realSubtotal:1000,realDate:'2027-01-11'}
  ]
 }});
 assert.equal(e.E.rentabilidad_capital.value,0.25);
 assert.equal(e.E.rentabilidad_capital_anualizada.value,null);
 assert.match(e.E.rentabilidad_capital_anualizada.note,/Periodo mínimo para anualización pendiente de validación Santiago \+ Mau/);
});

test('QA-D6 CxP nace de OC menos pagos reales vinculados',()=>{
 const project={id:'cxp',ordenesCompra:[{ocStateV2:'confirmada',id:'oc1',folio:'OC-1',partidas:[{cantidad:1,precioUnit:800,ivaBasis:'mas_iva'}]}],finance2027:{
  cashEvents:[{type:'pago',estimatedSubtotal:800,realSubtotal:300,realDate:'2027-01-10',obligationRef:'oc1'}]
 }};
 const linked=econ(project);
 assert.equal(linked.D.cuentas_por_pagar.value,500);
 assert.equal(linked.D.saldo_pagos_programados.value,500);
 const unlinked=econ({...project,finance2027:{cashEvents:[{type:'pago',estimatedSubtotal:800,realSubtotal:300,realDate:'2027-01-10'}]}});
 assert.equal(unlinked.D.cuentas_por_pagar.value,null);
 assert.match(unlinked.D.cuentas_por_pagar.note,/sin vínculo/i);
});
