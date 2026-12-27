import test from 'node:test';
import assert from 'node:assert/strict';
import monthly from '../../api/monthly-email.js';
import list from '../../api/inbox-list.js';
function setup(t){
 const env={...process.env},fetch=global.fetch;
 t.after(()=>{process.env=env;global.fetch=fetch;});
 Object.assign(process.env,{VERCEL_ENV:'production',SUPABASE_SERVICE_ROLE_KEY:'fake',RESEND_API_KEY:'fake',CRON_SECRET:'test-only'});
 return {status(code){this.code=code;return this;},json(body){return body;}};
}
test('El correo programado requiere autenticación, incluso cuando falta la configuración',async t=>{
 const res=setup(t);
 let sends=0;
 global.fetch=async()=>{sends++;return {ok:true};};
 for(const auth of [undefined,'Bearer wrong','Bearer test-only']){
  await monthly({method:'GET',headers:{authorization:auth}},res);
  assert.equal(res.code,auth==='Bearer test-only'?200:401);
 }
 delete process.env.CRON_SECRET;
 await monthly({method:'GET',headers:{authorization:'Bearer undefined'}},res);
 assert.equal(res.code,401);
 assert.equal(sends,1);
});
test('El empleado no recibe decisiones DF-001 ni solicitudes de terceros en la respuesta del servidor',async t=>{
 const res=setup(t),email='staff@example.invalid';
 const replies=[{id:'user'},[{email,role:'empleado',active:true}],
  [{id:'a',assigned_to:email,type:'aprobar_oferta'},{id:'b',created_by:email,type:'otro'},{id:'c',type:'otro'}]];
 global.fetch=async()=>({ok:true,json:async()=>replies.shift()});
 const data=await list({method:'GET',headers:{authorization:'Bearer fake'}},res);
 assert.deepEqual(data.items.map(x=>x.id),['b']);
 assert.equal(data.unreadCount,1);
});
