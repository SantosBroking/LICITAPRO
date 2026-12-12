import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDemoState } from './fixtures.js';
import { buildAttention2027 } from '../lib/attention2027.js';

test('DEV-002 fixtures cubren A/D/S y los seis perfiles sin datos reales',()=>{
  const state=createInitialDemoState();
  const projects=state.tables.projects.map(r=>r.data),companies=state.tables.companies.map(r=>r.data),inbox=state.tables.inbox_items,profiles=state.tables.user_profiles;
  assert.equal(profiles.length,6);
  const admin={...profiles.find(p=>p.name==='Santiago')};
  const a=buildAttention2027({projects,companies,inboxItems:inbox,profiles,user:admin});
  for(const prefix of ['A1:','A2:','A3:','D1:','D2:','S1:','S2:','S3:','S4:','S5:']) assert.ok(a.signals.some(s=>s.id.startsWith(prefix)),prefix+' no visible');
  for(const p of profiles) assert.ok(inbox.some(i=>i.assigned_to===p.email),'sin Inbox asignado: '+p.name);
  assert.ok(projects.some(p=>Array.isArray(p.activity)&&p.activity.length===0),'falta caso sin activity');
  assert.equal(state.tables.vehicles.length,20);
  assert.ok(!JSON.stringify(state).includes('santiago@brokingroup.com'));
});
