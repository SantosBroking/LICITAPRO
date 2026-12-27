import {onRequest} from '../functions/api/[[path]].js';
import cronWorker from '../cloudflare/cron-worker.js';
let resendCalls=0;
const profile={id:'user-fixture',email:'admin@fixture.invalid',name:'Admin Fixture',role:'admin',active:true,economics_read:null,economics_write:null,created_at:'2026-01-01T00:00:00Z'};
const project={id:'project-fixture',name:'Proyecto Ficticio',status:'prospecto',company:'Empresa Ficticia',sociedad:'BROKING'};
const vehicle={id:'vehicle-fixture',marca:'Marca Ficticia',modelo:'Modelo Ficticio'};
const company={id:'company-fixture',name:'Empresa Ficticia'};
const inbox={id:'inbox-fixture',type:'otro',status:'pendiente',title:'Pendiente ficticio',message:'',created_by:profile.email,assigned_to:null,data:{},history:[],created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z',seen_by_admin_at:null,seen_by_creator_at:null};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}})}
globalThis.fetch=async(input,init={})=>{
 const u=String(input),m=(init.method||'GET').toUpperCase();
 if(u.includes('/auth/v1/user'))return json({id:profile.id,email:profile.email});
 if(u.includes('/rest/v1/user_profiles'))return json([profile]);
 if(u.includes('/rest/v1/projects'))return json([{data:project,updated_at:'2026-01-01T00:00:00Z'}]);
 if(u.includes('/rest/v1/vehicles'))return json([{data:vehicle}]);
 if(u.includes('/rest/v1/companies'))return json([{data:company}]);
 if(u.includes('/rest/v1/config'))return json([{data:{customProducts:[],customStatuses:[]}}]);
 if(u.includes('/rest/v1/audit_log'))return json([]);
 if(u.includes('/rest/v1/inbox_items'))return m==='POST'?json([inbox],201):json([inbox]);
 if(u.includes('/rest/v1/ai_logs'))return json([]);
 if(u.includes('api.anthropic.com'))return json({id:'msg_fixture',content:[{type:'text',text:'Respuesta ficticia'}],usage:{input_tokens:12,output_tokens:8}});
 if(u.includes('api.resend.com')){resendCalls++;return json({id:'email_fixture'});}
 return json({});
};
const specs={
 'admin-users':{method:'POST',body:{action:'list'}},
 'ai-proxy':{method:'POST',body:{messages:[{role:'user',content:'Documento ficticio'}],tipo:'desconocido'}},
 'get-workspace-data':{method:'GET'},
 'inbox-create':{method:'POST',body:{type:'otro',title:'Pendiente ficticio',message:'Prueba'}},
 'inbox-list':{method:'GET'},
 'inbox-update':{method:'POST',body:{mark_seen:{ids:[]}}},
 'monthly-email':{method:'GET'},
 'save-company':{method:'POST',body:{entity:'company',payload:company}},
 'save-project':{method:'POST',body:{entity:'project',payload:project,expected_updated_at:'2026-01-01T00:00:00Z'}},
 'send-email':{method:'POST',body:{from:'Fixture <fixture@example.invalid>',to:['dest@example.invalid'],subject:'Prueba ficticia',html:'<p>Ficticio</p>'}},
};
const env={LP_DEPLOY_ENV:'production',CRON_SECRET:'cron-fixture',SUPABASE_SERVICE_ROLE_KEY:'service-fixture',ANTHROPIC_API_KEY:'anthropic-fixture',RESEND_API_KEY:'resend-fixture'};
function pct(a,p){const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor((s.length-1)*p))]}
for(const [route,s] of Object.entries(specs)){
 const vals=[];let bad=0;
 for(let i=0;i<100;i++){
  const req=new Request('https://fixture.invalid/api/'+route,{method:s.method,headers:{authorization:route==='monthly-email'?'Bearer cron-fixture':'Bearer fixture-token','content-type':'application/json'},body:s.body?JSON.stringify(s.body):undefined});
  const c0=process.cpuUsage();
  const r=await onRequest({env,request:req});
  const c=process.cpuUsage(c0);vals.push((c.user+c.system)/1000);
  if(r.status!==200)bad++;
  try{await r.text()}catch{}
 }
 const row={route,runs:100,bad,p50:+pct(vals,.50).toFixed(3),p95:+pct(vals,.95).toFixed(3),max:+Math.max(...vals).toFixed(3)};
 console.log(JSON.stringify(row));
 if(bad!==0) throw new Error(route+': ejecución no-200 en benchmark aislado');
 if(row.p95>=10) throw new Error(route+': p95 CPU >= 10 ms');
}
resendCalls=0;
let waited=null;
const cronResult=await cronWorker.scheduled({}, {LP_DEPLOY_ENV:'production',CRON_SECRET:'cron-fixture',RESEND_API_KEY:'resend-fixture'}, {waitUntil(p){waited=p;}});
if(waited) await waited;
console.log(JSON.stringify({cron:'monthly-email',status:cronResult.status,simulatedSendCalls:resendCalls,realEmailSent:false}));
if(cronResult.status!==200||resendCalls!==1) throw new Error('Cron aislado no produjo exactamente un envío simulado');
