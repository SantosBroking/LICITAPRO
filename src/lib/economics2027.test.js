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
 assert.equal(e.B.total_comprometido.value,2320);
 assert.deepEqual(e.B.total_comprometido.breakdown,{subtotal:2000,iva:320,total:2320});
 assert.equal(e.C.costos_reales.value,2320);
 assert.equal(e.C.costos_reales.breakdown.subtotal,2000);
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
