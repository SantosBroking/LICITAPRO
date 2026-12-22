import {transitionProjectV2} from '../lib/project_status_v2.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetDemoData,getDemoState,setDemoState,setDemoProfile,createDemoClient,readDemoAudit,subscribeDemoAudit } from './client.js';
import { handleDemoApiRequest } from './api.js';
import { buildAuditEntries } from '../lib/audit_v2.js';
const post=async(path,payload)=>{const r=await handleDemoApiRequest(path,{method:'POST',body:JSON.stringify(payload)});const j=await r.json();assert.equal(j.ok,true,JSON.stringify(j));return j;};
test('B2: cambios confirmados de proyecto, empresa, vehículo, config, Inbox y financiero alimentan una sola bitácora',async()=>{
 resetDemoData();const sb=createDemoClient();let count=0;
 const unsubscribe=subscribeDemoAudit(rows=>count=rows.length);
 const p=getDemoState().tables.projects[0].data;
 await post('/api/save-project',{entity:'project',payload:{...transitionProjectV2(p,'ganada',{id:'demo-santiago',name:'Santiago',role:'admin'},{confirmed:true}),montoEstimado:123456}});
 const audit=readDemoAudit();const event=audit.find(x=>x.entity==='projects'&&x.entityId===p.id);
 assert.equal(event.userId,'demo-santiago');assert.ok(event.timestamp);assert.ok(event.reason);
 const status=event.changes.find(c=>c.field==='data.status');assert.equal(status.before,p.status);assert.equal(status.after,'ganada');
 assert.ok(event.changes.some(c=>c.field==='data.montoEstimado'&&c.after===123456));
 const v=getDemoState().tables.vehicles[0].data;
 await post('/api/save-project',{entity:'vehicle',payload:{...v,ubicacion:'Patio B2'}});
 const c=getDemoState().tables.companies[0].data;
 await post('/api/save-company',{entity:'company',payload:{...c,telefono:'123456'}});
 const cfg=getDemoState().tables.config[0].data;
 await post('/api/save-company',{entity:'config',payload:{...cfg,notasB2:'demo'}});
 await sb.from('project_financials').upsert({project_id:p.id,data:{utilidad:123}});
 const j=await post('/api/inbox-create',{type:'otro',data:{title:'B2'}});
 await post('/api/inbox-update',{id:j.item.id,status:'aprobado',comentario:'Autorización de prueba'});
 for(const t of ['projects','vehicles','companies','config','project_financials','inbox_items'])assert.ok(readDemoAudit().some(x=>x.entity===t),t);
 assert.ok(readDemoAudit().some(x=>x.reason==='Autorización de prueba'));
 assert.equal(count,readDemoAudit().length);
 const r=await handleDemoApiRequest('/api/get-workspace-data');assert.equal((await r.json()).data.auditLog.length,count);
 const before=count;setDemoState(getDemoState());assert.equal(readDemoAudit().length,before);
 assert.ok((await sb.from('audit_log').delete()).error);assert.equal(readDemoAudit().length,before);
 unsubscribe();setDemoProfile('demo-eduardo');
 assert.deepEqual(readDemoAudit(),[]);assert.ok((await sb.from('audit_log').select('*')).error);
 assert.deepEqual((await (await handleDemoApiRequest('/api/get-workspace-data')).json()).data.auditLog,[]);
});
test('B2: no copia contraseñas, archivos ni credenciales a bitácora',()=>{
 const a={tables:{config:[{user_id:'d',data:{apiKey:'old',nested:{password:'p0'},file:'data:image/png;base64,AA'}}]}};
 const b={tables:{config:[{user_id:'d',data:{apiKey:'new-secret-value',nested:{password:'p1'},file:'data:image/png;base64,BB'}}]}};
 const rows=buildAuditEntries(a,b,{id:'actor',name:'Demo'},{at:'2026-12-21T00:00:00Z'});
 assert.equal(rows.length,1);assert.ok(rows[0].changes.length>=3);
 const s=JSON.stringify(rows);assert.ok(!s.includes('new-secret-value'));assert.ok(!s.includes('"p1"'));assert.ok(!s.includes('base64,BB'));
});
test('B2: inventario y archivo se auditan localmente; admin sin lectura financiera no recibe valores',async()=>{
 resetDemoData();const sb=createDemoClient();const state=getDemoState();
 state.meta.pkg02InventoryPreview={movements:[{id:'m1',reason:'Prueba movimiento'}],reservations:[]};
 setDemoState(state);await sb.storage.from('licitapro').upload('demo/test.txt',new Blob(['demo']));
 assert.ok(readDemoAudit().some(x=>x.entity==='inventory_movements'));assert.ok(readDemoAudit().some(x=>x.entity==='storage_objects'));
 await post('/api/admin-users',{action:'update',targetId:'demo-otro-admin',economics_read:false,economics_write:false});
 setDemoProfile('demo-otro-admin');assert.ok(readDemoAudit().length>0);assert.ok(readDemoAudit().every(x=>x.changes.length===0));
});

test('B2: no atribuye un motivo histórico a un cambio distinto',()=>{
 const a={tables:{projects:[{id:'p',data:{archivedReason:'Motivo anterior',montoEstimado:1}}]}};
 const b={tables:{projects:[{id:'p',data:{archivedReason:'Motivo anterior',montoEstimado:2}}]}};
 assert.equal(buildAuditEntries(a,b,{id:'demo'})[0].reason,'Motivo no capturado; cambio confirmado');
});
