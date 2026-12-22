import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);

function response(body,status=200){
 return {ok:status>=200&&status<300,status,async json(){return body},async text(){return JSON.stringify(body)}};
}
function resHarness(){
 let statusCode=200,payload=null;
 return {res:{status(c){statusCode=c;return this},json(x){payload=x;return x}},get:()=>({statusCode,payload})};
}
async function runHandler({item,profile,authorizers=[],versions=[],body,authId='auth-user',approverId='auth-user'}){
 const previousEnv=process.env.VERCEL_ENV,previousKey=process.env.SUPABASE_SERVICE_ROLE_KEY,previousFetch=global.fetch,previousApprover=process.env.LP_APPROVER_USER_ID;
 process.env.VERCEL_ENV='production';process.env.SUPABASE_SERVICE_ROLE_KEY='service-test';
 if(approverId===null)delete process.env.LP_APPROVER_USER_ID;else process.env.LP_APPROVER_USER_ID=approverId;
 const calls=[];
 global.fetch=async(url,opts={})=>{
   calls.push({url:String(url),opts});
   const u=String(url);
   if(u.includes('/auth/v1/user'))return response({id:authId});
   if(u.includes('/user_profiles'))return response([profile]);
   if(u.includes('/lp_authorizers'))return response(authorizers);
   if(u.includes('/quote_version'))return response(versions);
   if(u.includes('/inbox_items')&&opts.method==='PATCH')return response([{...item,status:JSON.parse(opts.body).status,history:JSON.parse(opts.body).history}]);
   if(u.includes('/inbox_items'))return response([item]);
   throw new Error('unexpected '+u);
 };
 const handler=require('../../api/inbox-update.js');
 const h=resHarness();
 try{await handler({method:'POST',headers:{authorization:'Bearer test'},body},h.res);return {...h.get(),calls};}
 finally{
   if(previousEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=previousEnv;
   if(previousKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=previousKey;
   if(previousApprover===undefined)delete process.env.LP_APPROVER_USER_ID;else process.env.LP_APPROVER_USER_ID=previousApprover;
   global.fetch=previousFetch;
 }
}

test('DF-001 productivo exige assigned_to + facultad + integridad de la misma versión',async()=>{
 const item={id:'i',type:'aprobar_oferta',status:'pendiente',assigned_to:'santiago@test.local',history:[],data:{quoteUid:'11111111-1111-4111-8111-111111111111',versionNumber:2,versionIntegrity:'hash2'}};
 const profile={email:'santiago@test.local',role:'admin',active:true};
 let r=await runHandler({item,profile,authorizers:[{email:profile.email,facultad:'aprobacion_oferta',active:true}],versions:[{integrity:'hash2'}],body:{id:'i',status:'aprobado'}});
 assert.equal(r.statusCode,200);
 assert.equal(r.payload.ok,true);
 assert.ok(r.calls.some(c=>c.url.includes('/lp_authorizers')));
 assert.ok(r.calls.some(c=>c.url.includes('/quote_version')));

 r=await runHandler({item,profile:{...profile,email:'otro@test.local'},authorizers:[],versions:[{integrity:'hash2'}],body:{id:'i',status:'aprobado'}});
 assert.equal(r.statusCode,403);

 r=await runHandler({item,profile,authorizers:[{email:profile.email,facultad:'aprobacion_oferta',active:true}],versions:[{integrity:'DISTINTA'}],body:{id:'i',status:'aprobado'}});
 assert.equal(r.statusCode,409);
});

test('DF-001 final no admite segunda decisión y devolución exige comentario',async()=>{
 const base={id:'i',type:'aprobar_oferta',assigned_to:'santiago@test.local',history:[],data:{quoteUid:'11111111-1111-4111-8111-111111111111',versionNumber:1,versionIntegrity:'h'}};
 const profile={email:'santiago@test.local',role:'admin',active:true};
 const auth=[{email:profile.email,facultad:'aprobacion_oferta',active:true}];
 let r=await runHandler({item:{...base,status:'aprobado'},profile,authorizers:auth,versions:[{integrity:'h'}],body:{id:'i',status:'rechazado',comentario:'x'}});
 assert.equal(r.statusCode,409);
 r=await runHandler({item:{...base,status:'pendiente'},profile,authorizers:auth,versions:[{integrity:'h'}],body:{id:'i',status:'cambios_solicitados',comentario:''}});
 assert.equal(r.statusCode,400);
});

test('tipo legacy conserva comportamiento admin previo y no consulta lp_authorizers',async()=>{
 const item={id:'legacy',type:'aprobar_precio',status:'pendiente',assigned_to:null,history:[],data:{}};
 const profile={email:'admin@test.local',role:'admin',active:true};
 const r=await runHandler({item,profile,body:{id:'legacy',status:'aprobado',comentario:''}});
 assert.equal(r.statusCode,200);assert.equal(r.payload.ok,true);
 assert.equal(r.calls.some(c=>c.url.includes('/lp_authorizers')),false);
 assert.equal(r.calls.some(c=>c.url.includes('/quote_version')),false);
});

test('B3: ID de cuenta exclusivo, no email, rol ni facultad antigua; ausencia de configuración falla cerrado',async()=>{
 const profile={email:'santiago@test.local',role:'admin',active:true};
 const item={id:'i',type:'aprobar_oferta',status:'pendiente',assigned_to:profile.email,history:[],data:{quoteUid:'11111111-1111-4111-8111-111111111111',versionNumber:1,versionIntegrity:'h'}};
 const input={item,profile,authorizers:[{email:profile.email,facultad:'aprobacion_oferta',active:true}],versions:[{integrity:'h'}],body:{id:'i',status:'aprobado'}};
 for(const override of [{authId:'other-id'},{approverId:null}]){const r=await runHandler({...input,...override});assert.equal(r.statusCode,403);assert.ok(!r.calls.some(c=>c.opts.method==='PATCH'));}
 const project={id:'p',type:'proyecto_nuevo',status:'pendiente',history:[],data:{}};
 assert.equal((await runHandler({item:project,profile,authId:'other-id',body:{id:'p',status:'aprobado'}})).statusCode,403);
 assert.equal((await runHandler({item:project,profile,body:{id:'p',status:'aprobado'}})).statusCode,200);
});
