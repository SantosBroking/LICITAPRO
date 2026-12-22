import test from 'node:test';import assert from 'node:assert/strict';
import {resetDemoData,setDemoProfile,getDemoState,readDemoAudit} from './client.js';
import {handleDemoApiRequest} from './api.js';
const post=async(path,body)=>{const r=await handleDemoApiRequest(path,{method:'POST',body:JSON.stringify(body)});return {status:r.status,...await r.json()};};
test('B6 private reminder: creator only, no shared audit content, forged owner rejected',async()=>{
 resetDemoData();setDemoProfile('demo-santiago');
 const call=p=>post('/api/save-company',{entity:'directory_reminder',payload:p});
 const created=await call({action:'create',companyId:'demo-company-broking',text:'PRIVATE-B6-test',owner_id:'demo-victoria'});
 assert.equal(created.status,200,JSON.stringify(created));assert.equal(created.reminder.owner_id,'demo-santiago');
 setDemoProfile('demo-victoria');
 assert.equal((await call({action:'list'})).reminders.length,0);
 assert.equal((await call({action:'update',id:created.reminder.id,expectedUpdatedAt:created.reminder.updated_at,text:'forged'})).status,409);
 setDemoProfile('demo-santiago');
 const saved=await call({action:'update',id:created.reminder.id,expectedUpdatedAt:created.reminder.updated_at,text:'PRIVATE-B6-changed',done:true});
 assert.equal(saved.status,200);assert.equal(saved.reminder.history.length,2);
 assert.ok(!JSON.stringify(readDemoAudit()).includes('PRIVATE-B6'));
});
test('B6 roles and issuer persistence with directory validation',async()=>{
 resetDemoData();setDemoProfile('demo-santiago');
 const p=getDemoState().tables.projects[0].data;
 const call=payload=>post('/api/save-project',{entity:'project',payload});
 const updated={...p,company:'BROKING',companyManagerIdV2:'demo-company-broking',empresaLicitante:'SATHRI',companyBidderIdV2:'demo-company-sathri',companyAlliesIdsV2:[],cotizacion:{...p.cotizacion,emitterIdV2:'demo-company-sathri'}};
 const saved=await call(updated);assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.project.companyManagerIdV2,'demo-company-broking');assert.equal(saved.project.cotizacion.emitterIdV2,'demo-company-sathri');
 assert.equal((await call({...saved.project,companyManagerIdV2:'nonexistent'})).status,409);
});
