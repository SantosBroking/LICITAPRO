import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require=createRequire(import.meta.url);
const tick=()=>new Promise(r=>setTimeout(r,0));

function makeRes(){
  let status=200,payload=null;
  return {res:{status(c){status=c;return this},json(v){payload=v;return v}},read:()=>({status,payload})};
}
function response(body,status=200){
  return {ok:status>=200&&status<300,status,async json(){return JSON.parse(JSON.stringify(body));},async text(){return JSON.stringify(body)}};
}
function withEnv(fn){
  return async()=>{
    const oldEnv=process.env.VERCEL_ENV,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY,oldFetch=global.fetch;
    process.env.VERCEL_ENV='production';process.env.SUPABASE_SERVICE_ROLE_KEY='service-test';
    try{return await fn(v=>{global.fetch=v;});}
    finally{
      global.fetch=oldFetch;
      if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;
      if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;
    }
  };
}
function authFetchPrefix(url){
  const u=String(url);
  if(u.includes('/auth/v1/user'))return response({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'});
  if(u.includes('/user_profiles'))return response([{email:'santiago@test.local',role:'admin',active:true}]);
  return null;
}
function requestProject(project,expected){
  return {method:'POST',headers:{authorization:'Bearer token'},body:{entity:'project',payload:project,expected_updated_at:expected}};
}

test('save-project: dos guardados simultáneos con la misma revisión producen un ganador y un 409',withEnv(async setFetch=>{
  let row={id:'p1',data:{id:'p1',name:'Inicial',company:'BROKING'},updated_at:'rev1'};
  let getCount=0,releaseGets;
  const bothGets=new Promise(r=>{releaseGets=r;});
  setFetch(async(url,opts={})=>{
    const a=authFetchPrefix(url);if(a)return a;
    const u=new URL(String(url));
    if(u.pathname.endsWith('/projects')&&(opts.method||'GET')==='GET'){
      getCount++; if(getCount===2)releaseGets();
      await bothGets;
      return response([{data:row.data,updated_at:row.updated_at}]);
    }
    if(u.pathname.endsWith('/projects')&&opts.method==='PATCH'){
      const expected=(u.searchParams.get('updated_at')||'').replace(/^eq\./,'');
      if(expected!==row.updated_at)return response([]);
      const body=JSON.parse(opts.body);row={id:'p1',data:body.data,updated_at:body.updated_at};
      return response([{data:row.data,updated_at:row.updated_at}]);
    }
    throw new Error('fetch inesperado '+url);
  });
  delete require.cache[require.resolve('../../api/save-project.js')];
  const handler=require('../../api/save-project.js');
  const h1=makeRes(),h2=makeRes();
  await Promise.all([
    handler(requestProject({id:'p1',name:'A',company:'BROKING',__serverUpdatedAt:'rev1'},'rev1'),h1.res),
    handler(requestProject({id:'p1',name:'B',company:'BROKING',__serverUpdatedAt:'rev1'},'rev1'),h2.res),
  ]);
  assert.deepEqual([h1.read().status,h2.read().status].sort((a,b)=>a-b),[200,409]);
  assert.equal([h1.read().payload,h2.read().payload].filter(x=>x?.code==='PROJECT_VERSION_CONFLICT').length,1);
}));

test('save-project: proyectos distintos no se bloquean y guardado sin conflicto conserva comportamiento',withEnv(async setFetch=>{
  const rows=new Map([
    ['p1',{data:{id:'p1',name:'Uno',company:'BROKING'},updated_at:'r1'}],
    ['p2',{data:{id:'p2',name:'Dos',company:'SATHRI'},updated_at:'r1'}],
  ]);
  setFetch(async(url,opts={})=>{
    const a=authFetchPrefix(url);if(a)return a;
    const u=new URL(String(url)),id=(u.searchParams.get('id')||'').replace(/^eq\./,'');
    if(u.pathname.endsWith('/projects')&&(opts.method||'GET')==='GET'){
      const row=rows.get(id);return response(row?[{data:row.data,updated_at:row.updated_at}]:[]);
    }
    if(u.pathname.endsWith('/projects')&&opts.method==='PATCH'){
      const expected=(u.searchParams.get('updated_at')||'').replace(/^eq\./,'');
      const row=rows.get(id);if(!row||row.updated_at!==expected)return response([]);
      const body=JSON.parse(opts.body);rows.set(id,{data:body.data,updated_at:body.updated_at});
      return response([{data:body.data,updated_at:body.updated_at}]);
    }
    throw new Error('fetch inesperado '+url);
  });
  delete require.cache[require.resolve('../../api/save-project.js')];
  const handler=require('../../api/save-project.js');
  const a=makeRes(),b=makeRes();
  await Promise.all([
    handler(requestProject({id:'p1',name:'Uno editado',company:'BROKING'},'r1'),a.res),
    handler(requestProject({id:'p2',name:'Dos editado',company:'SATHRI'},'r1'),b.res),
  ]);
  assert.equal(a.read().status,200);assert.equal(b.read().status,200);
  assert.equal(a.read().payload.project.name,'Uno editado');
  assert.equal(b.read().payload.project.name,'Dos editado');
  assert.ok(a.read().payload.updated_at);assert.ok(b.read().payload.updated_at);
}));

test('get-workspace-data productivo no consulta ni entrega Inbox/DF-001 a empleado',withEnv(async setFetch=>{
  const calls=[];
  setFetch(async(url,opts={})=>{
    calls.push(String(url));
    const u=String(url);
    if(u.includes('/auth/v1/user'))return response({id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'});
    if(u.includes('/user_profiles'))return response([{email:'eduardo@test.local',role:'empleado',active:true}]);
    if(u.includes('/projects'))return response([{data:{id:'p1',name:'P',company:'BROKING'},updated_at:'r1'}]);
    if(u.includes('/vehicles'))return response([]);
    if(u.includes('/companies'))return response([]);
    if(u.includes('/config'))return response([]);
    throw new Error('fetch inesperado '+url);
  });
  delete require.cache[require.resolve('../../api/get-workspace-data.js')];
  const handler=require('../../api/get-workspace-data.js'),h=makeRes();
  await handler({method:'GET',headers:{authorization:'Bearer token'}},h.res);
  assert.equal(h.read().status,200);
  assert.equal(Object.prototype.hasOwnProperty.call(h.read().payload.data,'inbox_items'),false);
  assert.equal(Object.prototype.hasOwnProperty.call(h.read().payload.data,'quote_versions'),false);
  assert.ok(calls.every(x=>!x.includes('/inbox_items')));
}));
