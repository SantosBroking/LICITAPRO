import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDemoState } from './fixtures.js';
import { buildAttention2027, WORK_BUCKETS } from '../lib/attention2027.js';
import { canView, sanitizeProjectTab } from '../lib/permissions.js';

test('DEV-002 iteración 2 fixtures cubren secciones y cinco bandejas en los seis perfiles',()=>{
  const state=createInitialDemoState();
  const projects=state.tables.projects.map(r=>r.data),companies=state.tables.companies.map(r=>r.data),inbox=state.tables.inbox_items,profiles=state.tables.user_profiles;
  assert.equal(profiles.length,6);
  const admin={...profiles.find(p=>p.name==='Santiago')};
  const a=buildAttention2027({projects,companies,inboxItems:inbox,profiles,user:admin});
  for(const prefix of ['A1:','A2:','A3:','D1:','D2:','S1:','S3:']) assert.ok(a.signals.some(s=>s.id.startsWith(prefix)),prefix+' no visible');
  assert.ok(!a.signals.some(s=>s.id.startsWith('S4:')||s.id.startsWith('S5:')),'persisten reglas de tiempo removidas');
  for(const profile of profiles){
    const q=buildAttention2027({projects,companies,inboxItems:inbox,profiles,user:profile}).work;
    for(const bucket of WORK_BUCKETS) assert.ok(q.buckets[bucket].length>0,profile.name+' sin '+bucket);
    assert.equal(new Set(q.items.map(i=>i.key)).size,q.items.length,profile.name+' tiene asuntos duplicados');
    q.items.forEach(i=>{
      assert.ok(i.action?.view,profile.name+' sin destino en '+i.key);
      if(i.action.view==='project_detail') assert.equal(sanitizeProjectTab(i.action.projTab,profile),i.action.projTab);
      else assert.equal(canView(i.action.view,profile),true,profile.name+' no puede abrir '+i.action.view);
    });
  }
  for(const type of ['Licitación pública','Venta privada','Compra interna','Otro','']) assert.ok(projects.some(p=>(p.tipoOperacion||'')===type),'falta tipoOperacion '+type);
  const awarded=new Set(['ganada','contrato','entrega','facturado']);
  const awardedIds=new Set(projects.filter(p=>awarded.has(p.status)).map(p=>p.id));
  const awardedVehicles=state.tables.vehicles.map(r=>r.data).filter(v=>awardedIds.has(v.projectId));
  assert.ok(awardedVehicles.some(v=>v.actaEntrega?.fechaEntrega),'falta entrega con acta');
  assert.ok(awardedVehicles.some(v=>!v.actaEntrega?.fechaEntrega),'falta entrega pendiente');
  assert.ok(projects.some(p=>p.status==='preparacion'&&p.fechaPropuesta),'falta fecha vencida sin avance');
  assert.equal(state.tables.vehicles.length,20);
  assert.ok(!JSON.stringify(state).includes('santiago@brokingroup.com'));
});
