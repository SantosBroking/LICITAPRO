import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoClient, resetDemoData, getDemoState, setDemoProfile } from './client.js';

test('cliente demo soporta cadenas Supabase usadas por LicitaPro', async () => {
  resetDemoData();
  const sb=createDemoClient();

  let r=await sb.from('projects').select('data').eq('user_id','demo-workspace-lp2027').order('updated_at',{ascending:false}).limit(2);
  assert.equal(r.error,null); assert.equal(r.data.length,2);

  r=await sb.from('user_profiles').select('name,email').eq('active',true).then(x=>x);
  assert.ok(r.data.length>=6);

  r=await sb.from('config').select('data').eq('user_id','demo-workspace-lp2027').maybeSingle();
  assert.ok(r.data?.data);

  await sb.from('companies').update({updated_at:'demo'}).eq('id','demo-company-broking');
  r=await sb.from('companies').select('*').eq('id','demo-company-broking').maybeSingle();
  assert.equal(r.data.updated_at,'demo');

  r=await sb.from('audit_log').insert({id:'a1',user_id:'demo-workspace-lp2027',data:{ok:true}});
  assert.ok(r.error,'no se permite fabricar entradas de bitácora');
  await sb.from('project_financials').upsert({project_id:'demo-broking-01',data:{x:1}});
  r=await sb.from('project_financials').select('*').eq('project_id','demo-broking-01').maybeSingle();
  assert.equal(r.data.data.x,1);

  r=await sb.from('vehicles').delete({count:'exact'}).eq('id','demo-veh-01').eq('user_id','demo-workspace-lp2027');
  assert.equal(r.count,1);
  await sb.from('projects').delete().filter('data->>id','eq','demo-privada-01');

  const {data:{session}}=await sb.auth.getSession();
  assert.ok(session.access_token);
  setDemoProfile('demo-eduardo');
  const {data:{session:employeeSession}}=await sb.auth.getSession();
  assert.equal(employeeSession.user.id,'demo-eduardo');

  const up=await sb.storage.from('licitapro').upload('demo/a.txt',new Blob(['a']));
  assert.equal(up.data.path,'demo/a.txt');
  assert.ok(getDemoState().tables.projects.length>=3);
});

test('método no implementado falla de forma visible', () => {
  const sb=createDemoClient();
  assert.throws(()=>sb.from('projects').rpc,/no implementado/);
});
