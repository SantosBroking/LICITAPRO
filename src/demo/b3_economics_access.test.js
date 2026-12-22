import test from 'node:test';
import assert from 'node:assert/strict';
import {resetDemoData,setDemoProfile,getDemoState,setDemoState,createDemoClient} from './client.js';
import {handleDemoApiRequest} from './api.js';
import {actorLabelV2,DEMO_HISTORY_ALIASES_V2} from '../lib/actor_identity_v2.js';
import {projectEconomicsResponseV2} from '../lib/economics_access_v2.js';
const post=async(path,payload)=>{let r=await handleDemoApiRequest(path,{method:'POST',body:JSON.stringify(payload)});return {status:r.status,...await r.json()}};
test('B3: admin without Economy cannot read capture; operational write preserves original',async()=>{
 resetDemoData();
 let state=getDemoState(),p=state.tables.projects[0];
 p.data.finance2027={testAmount:123};const id=p.id;setDemoState(state);
 assert.equal((await post('/api/admin-users',{action:'update',targetId:'demo-otro-admin',economics_read:false,economics_write:false})).status,200);
 setDemoProfile('demo-otro-admin');
 let ws=await (await handleDemoApiRequest('/api/get-workspace-data')).json();
 assert.equal(ws.data.projects.find(x=>x.id===id).finance2027,undefined);
 let r=await createDemoClient().from('projects').select('*').eq('id',id).maybeSingle();
 assert.equal(r.data.data.finance2027,undefined);
 const incoming=ws.data.projects.find(x=>x.id===id);
 r=await post('/api/save-project',{entity:'project',payload:{...incoming,finance2027:{testAmount:999}}});
 assert.equal(r.status,200);assert.equal(r.project.finance2027,undefined);
 assert.equal(getDemoState().tables.projects.find(x=>x.id===id).data.finance2027.testAmount,123);
 assert.equal(projectEconomicsResponseV2({nested:{finance2027:{x:1}}},{role:'admin',permissions:{economics_read:false,economics_write:false}}).nested.finance2027,undefined);
});
test('B3: historical alias is presentation-only and never guesses ambiguous identities',()=>{
 assert.equal(actorLabelV2('Eduardo Contreras demo',DEMO_HISTORY_ALIASES_V2),'Luis Eduardo (Admin) (registrado como Eduardo Contreras demo)');
 assert.equal(actorLabelV2('Otro nombre',DEMO_HISTORY_ALIASES_V2),'Otro nombre');
 assert.equal(actorLabelV2('x',[{name:'A',historyAliases:['x']},{name:'B',historyAliases:['x']}]),'x');
});
