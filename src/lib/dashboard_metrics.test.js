import test from 'node:test';
import assert from 'node:assert/strict';
import { FINAL_STATUS } from './constants.js';
import { getDashboardMetrics } from './dashboard_metrics.js';

test('dashboard_metrics equivale a los cálculos clásicos del Dashboard',()=>{
  const projects=[
    {id:'a',status:'preparacion',montoEstimado:100},
    {id:'b',status:'ganada',montoEstimado:200},
    {id:'c',status:'facturado',montoEstimado:300},
    {id:'d',status:'perdida',montoEstimado:400},
    {id:'e',status:'cancelada',montoEstimado:500},
  ];
  const vehicles=[{id:'v1',facturaGobierno:null},{id:'v2',facturaGobierno:{folio:'F-1'}}];
  const oldActive=projects.filter(p=>!FINAL_STATUS.includes(p.status));
  const oldWon=projects.filter(p=>['ganada','contrato','entrega','facturado','cobrado'].includes(p.status));
  const oldLost=projects.filter(p=>p.status==='perdida');
  const oldPipeline=oldWon.reduce((s,p)=>s+(p.montoEstimado||0),0);
  const oldInProcess=oldActive.filter(p=>!['ganada','contrato','entrega','facturado','cobrado'].includes(p.status)).reduce((s,p)=>s+(p.montoEstimado||0),0);
  const oldDecided=oldWon.length+oldLost.length;
  const oldConv=oldDecided>0?Math.round(oldWon.length/oldDecided*100):0;
  const m=getDashboardMetrics(projects,vehicles);
  assert.deepEqual(m.activeProjects,oldActive);
  assert.deepEqual(m.wonProjects,oldWon);
  assert.deepEqual(m.lostProjects,oldLost);
  assert.equal(m.pipelineAmount,oldPipeline);
  assert.equal(m.inProcessAmount,oldInProcess);
  assert.equal(m.totalVehicles,vehicles.length);
  assert.equal(m.unbilledVehicles,1);
  assert.equal(m.decidedCount,oldDecided);
  assert.equal(m.conversionRate,oldConv);
});
