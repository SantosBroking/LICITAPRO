import test from 'node:test';
import assert from 'node:assert/strict';
import { getDashboardMetrics } from './dashboard_metrics.js';
import { canonicalProjectGroup } from './project_groups.js';
test('B1: pipeline excluye adjudicadas, histórico, pruebas y archivados',()=>{
 const list=[
  {id:'a',status:'preparacion',montoEstimado:100},{id:'b',status:'ganada',montoEstimado:200,montoAdjudicado:190},
  {id:'c',status:'facturado',montoEstimado:300},{id:'d',status:'perdida',montoEstimado:400},
  {id:'e',status:'cancelada',montoEstimado:500},{id:'f',status:'cerrado',montoEstimado:600},
  {id:'g',status:'prospecto',montoEstimado:700,es_prueba:true},{id:'h',status:'prospecto',montoEstimado:800,archived:true},
  {id:'i',status:'cobrado',montoEstimado:1000},{id:'j',status:'contrato',montoEstimado:1100},
  {id:'k',status:'entrega',montoEstimado:1200},{id:'l',status:'no_identificado',montoEstimado:1300}
 ];
 const before=JSON.stringify(list);
 const m=getDashboardMetrics(list,[{id:'v1'},{id:'v2',facturaGobierno:{folio:'F-1'}}]);
 assert.equal(m.pipelineAmount,100);assert.equal(m.inProcessAmount,100);
 assert.equal(m.wonAmount,4390);assert.equal(m.wonEstimatedCount,5);
 assert.equal(m.wonProjects.length,6);assert.equal(m.lostProjects.length,1);
 assert.equal(m.executionAmount,1500);assert.equal(m.groups.sin_clasificar.length,1);
 assert.equal(m.totalVehicles,2);assert.equal(m.unbilledVehicles,1);
 assert.equal(JSON.stringify(list),before);
});
test('B1: conversión 7 ganadas,13 perdidas,11 canceladas = 35%',()=>{
 const rows=[...Array.from({length:7},()=>({status:'ganada'})),...Array.from({length:13},()=>({status:'perdida'})),...Array.from({length:11},()=>({status:'cancelada'}))];
 assert.equal(getDashboardMetrics(rows).conversionRate,35);
 assert.equal(canonicalProjectGroup({status:'contrato'}),'ganadas');
 assert.equal(canonicalProjectGroup({status:'facturado'}),'ejecucion');
});

import { shSumEjecutivo } from './excel.js';
import { businessDaysUntil } from './business_dates.js';
import { getProjectDateAlerts } from './date_alerts.js';

test('B1: resumen Excel y tablero comparten universo, pipeline, conversión y vehículos',()=>{
 const projects=[{id:'p',status:'prospecto',montoEstimado:100,dependencia:'Demo'},{id:'w',status:'ganada',montoEstimado:200},{id:'l',status:'perdida',montoEstimado:300},{id:'c',status:'cancelada',montoEstimado:400},{id:'t',status:'prospecto',es_prueba:true,montoEstimado:900},{id:'a',status:'prospecto',archived:true,montoEstimado:500}];
 const vehicles=[{id:'v',facturaGobierno:{folio:'F-1'}},{id:'x',es_prueba:true},{id:'y',archived:true}];
 const m=getDashboardMetrics(projects,vehicles),rows=shSumEjecutivo(projects,vehicles,[]).data;
 const row=name=>rows.find(r=>r[0]===name);
 assert.deepEqual(row('Pipeline'),['Pipeline',m.competingProjects.length,m.pipelineAmount]);
 assert.equal(row('Proyectos totales')[1],m.projects.length);
 assert.equal(row('Tasa de conversión')[1],m.conversionRate+'%');
 assert.equal(row('Vehículos totales')[1],m.totalVehicles);
 assert.equal(row('Facturados al cliente')[1],'1/1');
 assert.equal(rows.filter(r=>r[0]==='Prospecto')[0][1],1);
});
test('B1: fecha ausente no se inventa y alerta civil conserva -3 días',()=>{
 assert.equal(businessDaysUntil(undefined,'2026-12-21'),null);
 const alerts=getProjectDateAlerts({fechaFallo:'2026-12-18'},{now:'2026-12-22T03:00:00Z'});
 assert.equal(alerts.length,1);assert.equal(alerts[0].days,-3);assert.equal(alerts[0].level,'r');
});
