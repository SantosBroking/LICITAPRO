import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);

const response=(body,status=200)=>({ok:status>=200&&status<300,status,async json(){return structuredClone(body)},async text(){return JSON.stringify(body)}});
function makeRes(){let status=200,payload;return {res:{status(c){status=c;return this},json(v){payload=v;return v}},read:()=>({status,payload})};}
function req(token){return {method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:{to:['x@test.local'],subject:'s',html:'h'}};}
async function run({token='token',profile={active:true,role:'admin'},authStatus=200}={}){
 const oldEnv=process.env.VERCEL_ENV,oldKey=process.env.RESEND_API_KEY,oldFetch=global.fetch;
 process.env.VERCEL_ENV='production';process.env.RESEND_API_KEY='resend-test';
 const calls=[];
 global.fetch=async(url,opts={})=>{
  calls.push({url:String(url),method:opts.method||'GET'});
  const u=String(url);
  if(u.includes('/auth/v1/user'))return response({id:'u1'},authStatus);
  if(u.includes('/user_profiles'))return response(profile?[profile]:[]);
  if(u==='https://api.resend.com/emails')return response({id:'email-test'},200);
  throw new Error('red inesperada '+u);
 };
 try{
  delete require.cache[require.resolve('../../api/send-email.js')];
  const handler=require('../../api/send-email.js'),h=makeRes();
  await handler(req(token),h.res);
  return {...h.read(),calls};
 }finally{
  global.fetch=oldFetch;
  if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;
  if(oldKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=oldKey;
 }
}
test('REL-01 send-email sin token responde 401 y no toca red',async()=>{
 const r=await run({token:''});
 assert.equal(r.status,401);assert.equal(r.calls.length,0);
});
test('REL-01 send-email sesión inválida responde 401 sin Resend',async()=>{
 const r=await run({authStatus:401});
 assert.equal(r.status,401);assert.equal(r.calls.some(x=>x.url.includes('resend.com')),false);
});
test('REL-01 send-email perfil inactivo responde 403 sin Resend',async()=>{
 const r=await run({profile:{active:false,role:'admin'}});
 assert.equal(r.status,403);assert.equal(r.calls.some(x=>x.url.includes('resend.com')),false);
});
test('REL-01 send-email perfil activo envía con proveedor simulado',async()=>{
 const r=await run({profile:{active:true,role:'empleado'}});
 assert.equal(r.status,200);assert.equal(r.payload.ok,true);
 assert.equal(r.calls.filter(x=>x.url==='https://api.resend.com/emails').length,1);
});
test('REL-01 callers browser adjuntan sesión y monthly-email no usa relay',()=>{
 const reminders=readFileSync(new URL('../lib/email_reminders.js',import.meta.url),'utf8');
 const firmas=readFileSync(new URL('../lib/firmas.js',import.meta.url),'utf8');
 const projects=readFileSync(new URL('../views/Projects.js',import.meta.url),'utf8');
 const monthly=readFileSync(new URL('../../api/monthly-email.js',import.meta.url),'utf8');
 for(const src of [reminders,firmas,projects]){
  assert.match(src,/getSessionAuthHeaders/);
  assert.match(src,/\/api\/send-email/);
 }
 assert.doesNotMatch(monthly,/\/api\/send-email/);
 assert.match(monthly,/api\.resend\.com\/emails/);
});
