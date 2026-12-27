// LP-2027-QA-02 / H-01 — finance2027 nunca llega a un usuario sin acceso financiero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetDemoData, setDemoProfile, getDemoState } from './client.js';
import { handleDemoApiRequest } from './api.js';
import { sanitizeProjectForRole, sanitizeProjectUpdateForRole, removeSensitiveKeysDeep } from '../lib/data_sanitize.js';

const FIN = {
  offerValue:{ subtotal:1000000 },
  contractValue:{ subtotal:950000 },
  cashEvents:[
    { id:'c1', type:'cobro', estimatedSubtotal:500000, realSubtotal:400000, realDate:'2026-11-01' },
    { id:'p1', type:'pago', estimatedSubtotal:800000, realSubtotal:700000, realDate:'2026-10-01' },
  ],
  funding:[{ id:'f1', fundingSource:'Banco ficticio', principal:500000, rateOrCost:0.18, financialCostReal:15000 }],
  returnEvents:[{ id:'r1', subtotal:80000, effectiveDate:'2026-11-05' }],
  bondEvents:[{ id:'b1', subtotal:12000, issuedDate:'2026-09-20' }],
  intercompany:[{ id:'i1', direction:'cost', subtotal:50000, realDate:'2026-10-10' }],
  indirectCosts:[{ id:'x1', subtotal:30000 }],
};
const FORBIDDEN = ['finance2027','cashEvents','funding','returnEvents','bondEvents','intercompany'];
const leakedKeys = obj => { const s = JSON.stringify(obj); return FORBIDDEN.filter(k => s.includes('"'+k+'"')); };
const empleado = { role:'empleado', name:'Eduardo' };
const admin = { role:'admin', name:'Santiago' };

async function seedAsAdmin(){
  resetDemoData(); setDemoProfile('demo-santiago');
  const ws = await (await handleDemoApiRequest('/api/get-workspace-data')).json();
  const target = ws.data.projects[0];
  const r = await (await handleDemoApiRequest('/api/save-project',{ method:'POST', body:JSON.stringify({ entity:'project', payload:{ ...target, finance2027:FIN } }) })).json();
  assert.equal(r.ok, true);
  return target.id;
}
const storedFinance = id => (getDemoState().tables.projects||[]).map(r=>r.data).find(p=>p?.id===id)?.finance2027;

test('QA-02 H-01 empleado demo: payload sin finance2027 ni subclaves financieras', async()=>{
  const id = await seedAsAdmin();
  for (const profile of ['demo-eduardo','demo-mauricio','demo-victoria']) {
    setDemoProfile(profile);
    const ws = await (await handleDemoApiRequest('/api/get-workspace-data')).json();
    assert.equal(ws.ok, true);
    const p = ws.data.projects.find(x => x.id === id);
    assert.ok(p, 'el proyecto sigue visible para el empleado');
    assert.equal('finance2027' in p, false);
    assert.deepEqual(leakedKeys(ws.data), []);
  }
});

test('QA-02 H-01 sanitizeProjectForRole elimina finance2027 sin segunda capa', ()=>{
  const out = sanitizeProjectForRole({ id:'p1', name:'X', finance2027:FIN }, empleado);
  assert.equal('finance2027' in out, false);
  assert.deepEqual(leakedKeys(out), []);
});

test('QA-02 H-01 admin conserva finance2027 completo (servidor y demo)', async()=>{
  const out = sanitizeProjectForRole({ id:'p1', finance2027:FIN }, admin);
  assert.deepEqual(out.finance2027, FIN);
  const id = await seedAsAdmin();
  const ws = await (await handleDemoApiRequest('/api/get-workspace-data')).json();
  assert.deepEqual(ws.data.projects.find(x=>x.id===id).finance2027, FIN);
});

test('QA-02 H-01 empleado no sobrescribe ni borra finance2027 al guardar', async()=>{
  const id = await seedAsAdmin();
  setDemoProfile('demo-eduardo');
  const ws = await (await handleDemoApiRequest('/api/get-workspace-data')).json();
  const p = ws.data.projects.find(x=>x.id===id);
  await handleDemoApiRequest('/api/save-project',{ method:'POST', body:JSON.stringify({ entity:'project', payload:{ ...p, finance2027:{ cashEvents:[{ type:'cobro', realSubtotal:1, realDate:'2026-12-01' }] } } }) });
  assert.deepEqual(storedFinance(id), FIN);
  await handleDemoApiRequest('/api/save-project',{ method:'POST', body:JSON.stringify({ entity:'project', payload:{ ...p, name:p.name+' (editado)' } }) });
  assert.deepEqual(storedFinance(id), FIN);
});

test('QA-02 H-01 paridad demo no-admin vs composición server-side', async()=>{
  const id = await seedAsAdmin();
  const original = (getDemoState().tables.projects||[]).map(r=>r.data).find(p=>p?.id===id);
  const serverUser = { role:'empleado' }; // api/get-workspace-data.js construye appUser = { role }
  const server = removeSensitiveKeysDeep(sanitizeProjectForRole(original, serverUser), serverUser);
  server.__serverUpdatedAt=getDemoState().tables.projects.find(r=>r.id===id).updated_at; // misma revisión que la lectura autenticada
  setDemoProfile('demo-eduardo');
  const ws = await (await handleDemoApiRequest('/api/get-workspace-data')).json();
  const demo = ws.data.projects.find(x=>x.id===id);
  assert.deepEqual(Object.keys(demo).sort(), Object.keys(server).sort());
  assert.equal('finance2027' in demo, 'finance2027' in server);
  assert.equal('finance2027' in demo, false);
});

test('QA-D5 lector explícito recibe finance2027 pero no puede sobrescribirlo',()=>{
 const reader={role:'empleado',permissions:{economics_read:true,economics_write:false}};
 const original={id:'p',name:'X',finance2027:FIN};
 const visible=removeSensitiveKeysDeep(sanitizeProjectForRole(original,reader),reader);
 assert.deepEqual(visible.finance2027,FIN);
 const attempted=sanitizeProjectUpdateForRole(original,{...visible,finance2027:{cashEvents:[]}},reader);
 assert.deepEqual(attempted.finance2027,FIN);
});

test('QA-D5 escritor explícito puede actualizar finance2027 sin ampliar otros campos',()=>{
 const writer={role:'empleado',permissions:{economics_read:true,economics_write:true}};
 const original={id:'p',name:'X',finance2027:FIN};
 const incoming={id:'p',name:'X editado',finance2027:{cashEvents:[{type:'cobro',realSubtotal:10,realDate:'2026-12-01'}]}};
 const safe=sanitizeProjectUpdateForRole(original,incoming,writer);
 assert.deepEqual(safe.finance2027,incoming.finance2027);
});

test('QA-D5 admin solo lectura conserva finanzas originales ante intento de escritura',()=>{
 const mau={role:'admin',permissions:{economics_read:true,economics_write:false}};
 const original={id:'p',name:'X',finance2027:FIN};
 const incoming={...original,name:'X2',finance2027:{cashEvents:[]}};
 const safe=sanitizeProjectUpdateForRole(original,incoming,mau);
 assert.equal(safe.name,'X2');
 assert.deepEqual(safe.finance2027,FIN);
});

test('QA-D5 Mau demo recibe finanzas en payload pero save-project no las modifica',async()=>{
 const id=await seedAsAdmin();
 setDemoProfile('demo-mau');
 const ws=await (await handleDemoApiRequest('/api/get-workspace-data')).json();
 const visible=ws.data.projects.find(x=>x.id===id);
 assert.deepEqual(visible.finance2027,FIN);
 const attempted={...visible,finance2027:{cashEvents:[]}};
 const r=await (await handleDemoApiRequest('/api/save-project',{method:'POST',body:JSON.stringify({entity:'project',payload:attempted})})).json();
 assert.equal(r.ok,true);
 assert.deepEqual(storedFinance(id),FIN);
});
