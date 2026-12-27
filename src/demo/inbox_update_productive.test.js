import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);

const response=(body,status=200)=>({ok:status>=200&&status<300,status,async json(){return JSON.parse(JSON.stringify(body));},async text(){return JSON.stringify(body)}});
function harness(){let status=200,payload=null;return {res:{status(c){status=c;return this},json(v){payload=v;return v}},read:()=>({status,payload})};}

async function invoke({conflict=false,type='aprobar_oferta',email='santiago@test.local',assigned='santiago@test.local',authorizer=true,versionIntegrity='hash1',storedIntegrity='hash1',itemStatus='pendiente',authId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}={}){
  const oldEnv=process.env.VERCEL_ENV,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY,oldFetch=global.fetch,oldApprover=process.env.LP_APPROVER_USER_ID;
  process.env.VERCEL_ENV='production';process.env.SUPABASE_SERVICE_ROLE_KEY='service';
  process.env.LP_APPROVER_USER_ID='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const calls=[];
  global.fetch=async(url,opts={})=>{
    calls.push([String(url),opts.method||'GET']);
    const u=String(url);
    if(u.includes('/auth/v1/user'))return response({id:authId});
    if(u.includes('/user_profiles'))return response([{email,role:'admin',active:true}]);
    if(u.includes('/inbox_items')&&(opts.method||'GET')==='GET')return response([{
      id:'i1',updated_at:'2026-07-01T00:00:00.123Z',type,status:itemStatus,assigned_to:assigned,history:[],
      data:{quoteUid:'11111111-1111-4111-8111-111111111111',versionNumber:1,versionIntegrity}
    }]);
    if(u.includes('/lp_authorizers'))return response(authorizer?[{email,facultad:'aprobacion_oferta',active:true}]:[]);
    if(u.includes('/quote_version'))return response([{integrity:storedIntegrity}]);
    if(u.includes('/inbox_items')&&opts.method==='PATCH')return response(conflict?[]:[{id:'i1',type,status:'aprobado'}]);
    throw new Error('fetch inesperado '+u);
  };
  delete require.cache[require.resolve('../../api/inbox-update.js')];
  const handler=require('../../api/inbox-update.js'),h=harness();
  try{
    await handler({method:'POST',headers:{authorization:'Bearer token'},body:{id:'i1',status:'aprobado',comentario:''}},h.res);
    return {...h.read(),calls};
  } finally {
    global.fetch=oldFetch;
    if(oldApprover===undefined)delete process.env.LP_APPROVER_USER_ID;else process.env.LP_APPROVER_USER_ID=oldApprover;
    if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;
    if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;
  }
}

test('inbox-update productivo DF-001 exige assigned_to + facultad + misma integridad',async()=>{
  assert.equal((await invoke()).status,200);
  assert.equal((await invoke({assigned:'thiago@test.local'})).status,403);
  assert.equal((await invoke({authorizer:false})).status,403);
  assert.equal((await invoke({storedIntegrity:'otra'})).status,409);
  assert.equal((await invoke({itemStatus:'aprobado'})).status,409);
});

test('admin genérico no obtiene facultad DF-001 por ser admin',async()=>{
  const r=await invoke({email:'otro-admin@test.local',assigned:'otro-admin@test.local',authorizer:true,authId:'other-auth-id'});
  assert.equal(r.status,403);
  assert.match(r.payload.error,/aprobador exclusivo/i);
  assert.ok(!r.calls.some(([u,m])=>m==='PATCH'));
});

test('tipo no DF-001 mantiene el camino legacy sin consultar registro ni versión',async()=>{
  const r=await invoke({type:'aprobar_precio',authorizer:false,storedIntegrity:'otra'});
  assert.equal(r.status,200);
  assert.ok(r.calls.some(([u,m])=>u.includes('/inbox_items')&&m==='PATCH'));
  assert.ok(r.calls.every(([u])=>!u.includes('/lp_authorizers')&&!u.includes('/quote_version')));
});

test('Una revisión concurrente no pisa el historial y queda limitada al espacio de trabajo',async()=>{
 const r=await invoke({type:'proyecto_nuevo',conflict:true});
 assert.equal(r.status,409);
 const urls=r.calls.filter(([u])=>u.includes('/inbox_items')).map(([u])=>new URL(u));
 assert.equal(urls.length,2);
 for(const url of urls)assert.ok(url.searchParams.get('user_id')?.startsWith('eq.'));
 assert.equal(urls[1].searchParams.get('updated_at'),'eq.2026-07-01T00:00:00.123Z');
 assert.equal(urls[1].searchParams.get('status'),'eq.pendiente');
 assert.equal((await invoke({itemStatus:'cambios_solicitados'})).status,409);
});
