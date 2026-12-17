import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
const response=(body,status=200)=>({ok:status>=200&&status<300,status,async json(){return structuredClone(body)},async text(){return JSON.stringify(body)}});
const makeRes=()=>{let status=200,payload;return {res:{status(c){status=c;return this},json(v){payload=v;return v}},read:()=>({status,payload})}};
async function runWith(profile,entity,payload,original){
 const oldEnv=process.env.VERCEL_ENV,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY,oldFetch=global.fetch;
 process.env.VERCEL_ENV='production';process.env.SUPABASE_SERVICE_ROLE_KEY='service-test';
 const calls=[];
 global.fetch=async(url,opts={})=>{
  calls.push({url:String(url),method:opts.method||'GET'});
  const u=String(url);
  if(u.includes('/auth/v1/user'))return response({id:'u1',email:profile.email});
  if(u.includes('/user_profiles'))return response([profile]);
  if(entity==='project'&&u.includes('/projects')&&(opts.method||'GET')==='GET')return response([{data:original,updated_at:'r1'}]);
  if(entity==='vehicle'&&u.includes('/vehicles')&&(opts.method||'GET')==='GET')return response([{data:original}]);
  if(opts.method==='PATCH')return response([{data:JSON.parse(opts.body).data,updated_at:'r2'}]);
  if(opts.method==='POST')return response([]);
  throw new Error('fetch inesperado '+u);
 };
 try{
  delete require.cache[require.resolve('../../api/save-project.js')];
  const handler=require('../../api/save-project.js'),h=makeRes();
  const body=entity==='project'?{entity,payload,expected_updated_at:'r1'}:{entity,payload};
  await handler({method:'POST',headers:{authorization:'Bearer t'},body},h.res);
  return {...h.read(),calls};
 }finally{
  global.fetch=oldFetch;
  if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;
  if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;
 }
}
test('P02-12 servidor impide que empleado archive proyecto o vehículo',async()=>{
 const employee={email:'e@test.local',name:'E',role:'empleado',active:true};
 let r=await runWith(employee,'project',{id:'p1',name:'P',archived:true},{id:'p1',name:'P'});
 assert.equal(r.status,403);assert.equal(r.calls.some(x=>x.method==='PATCH'),false);
 r=await runWith(employee,'vehicle',{id:'v1',vin:'VIN',archived:true},{id:'v1',vin:'VIN'});
 assert.equal(r.status,403);assert.equal(r.calls.some(x=>x.method==='POST'||x.method==='PATCH'),false);
});
test('P02-12 archivar proyecto admin no ejecuta ninguna operación sobre vehicles',async()=>{
 const admin={email:'a@test.local',name:'A',role:'admin',active:true};
 const r=await runWith(admin,'project',{id:'p1',name:'P',archived:true,archivedReason:'cierre'},{id:'p1',name:'P'});
 assert.equal(r.status,200);
 assert.equal(r.calls.some(x=>x.url.includes('/vehicles')),false);
 assert.equal(r.payload.project.archived,true);
});
function walk(dir){
 return readdirSync(dir).flatMap(name=>{const p=join(dir,name);return statSync(p).isDirectory()?walk(p):[p]});
}
test('P02-12 no quedan DELETE de projects/vehicles en código src de aplicación',()=>{
 const files=walk(new URL('../',import.meta.url).pathname).filter(p=>p.endsWith('.js')&&!p.endsWith('.test.js'));
 for(const p of files){
  const s=readFileSync(p,'utf8');
  assert.equal(/from\(['"]projects['"]\)\.delete\s*\(/.test(s),false,p);
  assert.equal(/from\(['"]vehicles['"]\)\.delete\s*\(/.test(s),false,p);
 }
});
