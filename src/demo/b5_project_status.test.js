import test from 'node:test';import assert from 'node:assert/strict';
import {resetDemoData,getDemoState,readDemoAudit,setDemoProfile} from './client.js';
import {handleDemoApiRequest} from './api.js';
import {transitionProjectV2} from '../lib/project_status_v2.js';
const actor={id:'demo-santiago',name:'Santiago',role:'admin'};
const post=async p=>{const r=await handleDemoApiRequest('/api/save-project',{method:'POST',body:JSON.stringify({entity:'project',payload:p})});return {status:r.status,...await r.json()};};
test('B5 cycle persisted in demo; every transition appears in audit; illegal close rejected',async()=>{
 resetDemoData();setDemoProfile('demo-santiago');
 let p={id:'b5-cycle-synthetic',name:'Proyecto B5 demo',status:'prospecto',tipoOperacion:'Venta privada',montoEstimado:1000};
 let r=await post(p);assert.equal(r.status,200,JSON.stringify(r));p=r.project;
 for(const to of ['analisis','preparacion','aclaraciones','presentada','evaluacion','ganada','contrato','entrega','facturado','cobrado','cerrado']){
  assert.equal((await post({...p,status:to})).status,409,to);
  const n=transitionProjectV2(p,to,actor,{confirmed:true,operation:true,finance:true});
  r=await post(n);assert.equal(r.status,200,JSON.stringify(r));p=r.project;
 }
 const events=readDemoAudit().filter(x=>x.entityId===p.id&&x.changes.some(c=>c.field==='data.status'));
 assert.equal(events.length,11);assert.equal(p.status,'cerrado');assert.equal(p.statusHistory.length,11);
 assert.equal(getDemoState().tables.projects.find(x=>x.id===p.id).data.status,'cerrado');
});
