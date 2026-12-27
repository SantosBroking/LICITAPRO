import adminUsers from '../../api/admin-users.js';
import aiProxy from '../../api/ai-proxy.js';
import getWorkspaceData from '../../api/get-workspace-data.js';
import inboxCreate from '../../api/inbox-create.js';
import inboxList from '../../api/inbox-list.js';
import inboxUpdate from '../../api/inbox-update.js';
import monthlyEmail from '../../api/monthly-email.js';
import saveCompany from '../../api/save-company.js';
import saveProject from '../../api/save-project.js';
import sendEmail from '../../api/send-email.js';

const HANDLERS=new Map([
['/api/admin-users',adminUsers],['/api/ai-proxy',aiProxy],
['/api/get-workspace-data',getWorkspaceData],['/api/inbox-create',inboxCreate],
['/api/inbox-list',inboxList],['/api/inbox-update',inboxUpdate],
['/api/monthly-email',monthlyEmail],['/api/save-company',saveCompany],
['/api/save-project',saveProject],['/api/send-email',sendEmail],
]);
const ENV_KEYS=['CRON_SECRET','SUPABASE_SERVICE_ROLE_KEY','ANTHROPIC_API_KEY','RESEND_API_KEY'];

function installRuntimeEnv(env={}){
  process.env.VERCEL_ENV=env.LP_DEPLOY_ENV==='production'?'production':'preview';
  for(const key of ENV_KEYS){
    if(env[key]!==undefined&&env[key]!==null) process.env[key]=String(env[key]);
    else delete process.env[key];
  }
}
function makeResponseAdapter(){
  let statusCode=200;
  const headers=new Headers({'Content-Type':'application/json; charset=utf-8'});
  const res={
    status(code){statusCode=Number(code)||500;return res;},
    json(payload){return new Response(JSON.stringify(payload),{status:statusCode,headers});},
  };
  return res;
}
export async function onRequest(context){
  installRuntimeEnv(context.env);
  const pathname=new URL(context.request.url).pathname;
  const handler=HANDLERS.get(pathname);
  if(!handler)return new Response(JSON.stringify({ok:false,error:'Endpoint no encontrado'}),{status:404,headers:{'Content-Type':'application/json; charset=utf-8'}});
  let body;
  if(!['GET','HEAD'].includes(context.request.method)) body=await context.request.text();
  const req={method:context.request.method,headers:Object.fromEntries([...context.request.headers.entries()].map(([k,v])=>[k.toLowerCase(),v])),body};
  const response=await handler(req,makeResponseAdapter());
  if(response instanceof Response)return response;
  return new Response(JSON.stringify({ok:false,error:'Respuesta inválida del endpoint'}),{status:500,headers:{'Content-Type':'application/json; charset=utf-8'}});
}
