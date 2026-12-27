import {Refusal,check} from './model.js';
import {Operations} from './store.js';

// Bridge for an authenticated Node backend. No route or production switch is
// installed. A private SQL connection and a verified Supabase client are injected.
export function authenticatedAdapter({pool,auth,workspace,approverId,signerIds=[],stage}){
 const store=new Operations(pool,{
  workspace,
  async profile(client,actor){
   const {rows:[u]}=await client.query('select active,role,economics_read,economics_write from public.user_profiles where id=$1',[actor.subject]);
   check(u?.active&&['admin','empleado'].includes(u.role),'Sesión inactiva.',403);
   actor.admin=actor.admin&&u.role==='admin';
   // The new ledger requires affirmative grants in both sources. Leave
   // historical defaults for existing modules untouched.
   actor.finance_write=actor.finance_write&&actor.admin&&u.economics_write===true;
   actor.finance_read=actor.finance_write||(actor.finance_read&&actor.admin&&(u.economics_read===true||u.economics_write===true));
   actor.approver=actor.admin&&actor.approver&&actor.subject===approverId;
   actor.signer=actor.admin&&actor.signer&&signerIds.includes(actor.subject);
  },
  async source(client,key){
   const {rows}=await client.query('select data from public.projects where user_id=$1 and id=$2',[workspace,key]);return rows[0]?.data;
  }
 });
 return async (authorization,cmd)=>{
  if(stage!=='isolated'||process.env.VERCEL_ENV==='production')throw new Refusal('Adaptador inactivo.',503);
  check(/^Bearer \S+$/.test(authorization||''),'Sesión requerida.',401);
  const {data,error}=await auth.getUser(authorization.slice(7));
  check(!error&&data?.user?.id,'Sesión no válida.',401);
  return store.run(data.user.id,cmd);
 };
}
