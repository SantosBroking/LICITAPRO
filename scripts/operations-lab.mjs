import {randomUUID} from 'node:crypto';
import pg from '../server/operations/node_modules/pg/lib/index.js';
import {DEMO_PROFILES} from '../src/demo/profiles.js';
import {createInitialDemoState} from '../src/demo/fixtures.js';
import {Operations} from '../server/operations/store.js';
import {check,Refusal} from '../server/operations/model.js';

export const labSpace='isolated-lab-02';
export function config(directory,db='lp_m2',role='lp_lab_app'){
 if(!directory?.startsWith('/')||!['lp_m2','lp_m2_test'].includes(db)||process.env.VERCEL_ENV)throw Error('Only local Unix database sockets allowed');
 return {host:directory,port:55432,database:db,user:role,ssl:false,connectionTimeoutMillis:4000,statement_timeout:8000};
}
export async function seed(pool){
 const projects=createInitialDemoState().tables.projects.map(r=>r.data);
 for(const society of ['BROKING','SATHRI']){
  await pool.query('insert into lp_execution.books(workspace,society) values($1,$2) on conflict do nothing',[labSpace,society]);
  for(const p of DEMO_PROFILES){
   if(p.id==='demo-eduardo'&&society!=='BROKING'||p.id==='demo-victoria'&&society!=='SATHRI')continue;
   const signers=['demo-santiago','demo-mauricio-admin','demo-luis-eduardo'];
   await pool.query('insert into lp_execution.members(workspace,society,subject,label,active,admin,finance_read,finance_write,approver,signer) values($1,$2,$3,$4,true,$5,$6,$7,$8,$9) on conflict do nothing',
    [labSpace,society,p.id,p.name,p.role==='admin',p.economics_read===true,p.economics_write===true,p.id==='demo-santiago',signers.includes(p.id)]);
  }
 }
 return projects;
}
// The owner-only laboratory has selectable synthetic identities. Tokens are
// server generated, kept in memory and never used for production identity.
export async function lab(directory,database){
 const pool=new pg.Pool(config(directory,database)),sessions=new Map();
 await pool.query('select revision from lp_execution.books limit 1');
 const projects=createInitialDemoState().tables.projects.map(r=>r.data);
 const store=new Operations(pool,{workspace:labSpace,source:async(_,id,x,society)=>{
  const seed=projects.find(p=>p.id===id);
  if(seed)return seed;
  // New legacy projects only exist in the local synthetic workspace.
  if(/^proj-[A-Za-z0-9-]+$/.test(id)&&typeof x.sourceName==='string'&&x.sourceName.length<=140)
   return {id,name:x.sourceName,company:society,folioProyecto:x.ref};
 }});
 return async function handle(req,res,path){
  const send=(status,payload)=>res.writeHead(status,{'Content-Type':'application/json','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(payload));
  try{
   check(req.method==='POST'&&req.headers['content-type']==='application/json'&&req.headers['x-lp-lab']==='2'&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin'),'Petición no permitida.',403);
   let raw='';
   req.setEncoding('utf8');
   for await(const chunk of req){raw+=chunk;check(raw.length<=3000000,'Solicitud demasiado grande.',413);}
   let body;
   try{body=JSON.parse(raw);}catch{throw new Refusal('Petición inválida.',400);}
   if(path==='/execution/session'){
    const p=DEMO_PROFILES.find(p=>p.id===body?.profile);
    check(p?.active,'Perfil de prueba desconocido.',403);
    for(const [k,s] of sessions)if(s.until<Date.now())sessions.delete(k);
    if(sessions.size>512)sessions.delete(sessions.keys().next().value);
    const token=randomUUID();
    sessions.set(token,{subject:p.id,until:Date.now()+3600000});
    return send(200,{token});
   }
   const s=sessions.get(req.headers['x-lp-session']);
   check(s&&s.until>Date.now(),'La sesión terminó. Recarga para continuar.',401);
   return send(200,await store.run(s.subject,body));
  }catch(e){
   if(e instanceof Refusal)return send(e.status,{error:e.message});
   console.error('Operaciones',e.code||e.name);
   return send(503,{error:'No se pudo verificar el cambio. Actualiza y revisa la bitácora antes de repetirlo.'});
  }
 };
}
