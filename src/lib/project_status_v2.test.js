import test from 'node:test';
import assert from 'node:assert/strict';
import {transitionProjectV2,availableProjectStatusesV2,validateProjectStatusSaveV2,validateProjectFormV2} from './project_status_v2.js';
import {KANBAN_COLS} from './constants.js';
const u={id:'demo-santiago',name:'Santiago',role:'admin'};
test('B5 complete cycle and double closure confirmation',()=>{
 let p={status:'prospecto'};
 for(const s of ['analisis','preparacion','aclaraciones','presentada','evaluacion','ganada','contrato','entrega','facturado','cobrado']){
  assert.throws(()=>transitionProjectV2(p,s,u));
  const n=transitionProjectV2(p,s,u,{confirmed:true});assert.equal(validateProjectStatusSaveV2(p,n,u).ok,true);p=n;
 }
 assert.ok(!availableProjectStatusesV2(p,u,{operation:true}).some(x=>x.id==='cerrado'));
 assert.throws(()=>transitionProjectV2(p,'cerrado',u,{confirmed:true,operation:true}));
 const n=transitionProjectV2(p,'cerrado',u,{confirmed:true,operation:true,finance:true});
 assert.equal(n.statusHistory.length,11);assert.equal(validateProjectStatusSaveV2(p,n,u).ok,true);assert.equal(validateProjectStatusSaveV2(p,{...p,status:'cerrado'},u).ok,false);
 assert.equal(validateProjectStatusSaveV2(n,{...n,statusHistory:[]},u).ok,false);
});
test('B5 terminal reasons and administrator reversal',()=>{
 for(const s of ['perdida','cancelada']){
 const p={status:'ganada'};assert.throws(()=>transitionProjectV2(p,s,u,{confirmed:true}));
 const n=transitionProjectV2(p,s,u,{confirmed:true,reason:'Demo'});assert.throws(()=>transitionProjectV2(n,'ganada',{id:'e',role:'empleado'},{confirmed:true,reason:'Reabrir'}));
 assert.equal(transitionProjectV2(n,'ganada',u,{confirmed:true,reason:'Reabrir'}).status,'ganada');
 }
 for(const s of ['cerrado','perdida','cancelada','cobrado'])assert.ok(KANBAN_COLS.includes(s));
});
test('B5 field errors',()=>{const e=validateProjectFormV2({name:'',tipoOperacion:'',montoEstimado:-1,fechaPropuesta:'2026-12-20',fechaFallo:'2026-12-18'});for(const k of ['name','tipoOperacion','montoEstimado','fechaFallo'])assert.ok(e[k]);});
