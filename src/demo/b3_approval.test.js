import test from 'node:test';
import assert from 'node:assert/strict';
import {resetDemoData,setDemoProfile,getDemoState,readDemoAudit,createDemoClient} from './client.js';
import {handleDemoApiRequest} from './api.js';
import {getPermissions} from '../lib/permissions.js';
import {selectUserDecisions,buildWorkQueue2027} from '../lib/attention2027.js';
const post=async(path,body)=>{const r=await handleDemoApiRequest(path,{method:'POST',body:JSON.stringify(body)});return {status:r.status,...await r.json()};};
test('V08 B3: three approved demo admins, only Santiago decides new projects',async()=>{
 resetDemoData();
 const profiles=getDemoState().tables.user_profiles;
 for(const id of ['demo-santiago','demo-mauricio-admin','demo-luis-eduardo']){
  const p=profiles.find(x=>x.id===id);assert.equal(p.role,'admin');assert.equal(p.economics_read,true);assert.equal(p.economics_write,true);
 }
 setDemoProfile('demo-mauricio-admin');
 const r=await post('/api/inbox-create',{type:'proyecto_nuevo',project_id:'demo-broking-01',title:'Proyecto B3',assigned_to:'wrong@test.local'});
 assert.equal(r.status,200);assert.equal(r.item.assigned_to,'santiago@demo.local');
 for(const id of ['demo-mauricio-admin','demo-luis-eduardo','demo-otro-admin','demo-victoria']){
  setDemoProfile(id);assert.equal((await post('/api/inbox-update',{id:r.item.id,status:'aprobado'})).status,403);
 }
 setDemoProfile('demo-santiago');
 const items=getDemoState().tables.inbox_items,actor=profiles.find(x=>x.id==='demo-santiago');
 assert.ok(selectUserDecisions(items,actor).some(x=>x.source.ref===r.item.id));
 assert.ok(buildWorkQueue2027({inboxItems:items,user:actor}).items.some(x=>x.source.ref===r.item.id));
 assert.equal((await post('/api/inbox-update',{id:r.item.id,status:'aprobado'})).status,200);
 assert.ok(readDemoAudit().some(x=>x.entityId===r.item.id&&x.userId==='demo-santiago'));
 assert.equal((await post('/api/inbox-update',{id:r.item.id,status:'rechazado'})).status,409);
});
test('B3 direct demo query cannot fabricate user role or decision',async()=>{
 resetDemoData();setDemoProfile('demo-luis-eduardo');
 const sb=createDemoClient();assert.ok((await sb.from('user_profiles').update({role:'admin'}).eq('id','demo-victoria')).error);
});
