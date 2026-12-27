const names=['admin-users','ai-proxy','get-workspace-data','inbox-create','inbox-list','inbox-update','monthly-email','save-company','save-project','send-email'];
const handlers={};for(const n of names)handlers[n]=(await import('../api/'+n+'.js')).default;
const profile={id:'u-fixture',email:'admin@fixture.invalid',name:'Admin Fixture',role:'admin',active:true,economics_read:null,economics_write:null,created_at:'2026-01-01T00:00:00Z'};
const project={id:'p-fixture',name:'Proyecto Ficticio',status:'prospecto'};const company={id:'c-fixture',name:'Empresa Ficticia'};
let resendCalls=0;
function j(x,s=200){return new Response(JSON.stringify(x),{status:s,headers:{'content-type':'application/json'}})}
globalThis.fetch=async(input,init={})=>{const u=String(input),m=(init.method||'GET').toUpperCase();
 if(u.includes('/auth/v1/user'))return j({id:profile.id,email:profile.email});
 if(u.includes('/rest/v1/user_profiles'))return j([profile]);
 if(u.includes('/rest/v1/projects'))return j([{data:project,updated_at:'2026-01-01T00:00:00Z'}]);
 if(u.includes('/rest/v1/vehicles'))return j([{data:{id:'v-fixture'}}]);
 if(u.includes('/rest/v1/companies'))return j([{data:company}]);
 if(u.includes('/rest/v1/config'))return j([{data:{}}]);
 if(u.includes('/rest/v1/audit_log'))return j([]);
 if(u.includes('/rest/v1/inbox_items'))return m==='POST'?j([{id:'i-fixture'}],201):j([]);
 if(u.includes('/rest/v1/ai_logs'))return j([]);
 if(u.includes('api.anthropic.com'))return j({content:[{type:'text',text:'fixture'}]});
 if(u.includes('api.resend.com')){resendCalls++;return j({id:'email-fixture'});}
 return j({});};
process.env.CRON_SECRET='cron-fixture';process.env.VERCEL_ENV='production';process.env.SUPABASE_SERVICE_ROLE_KEY='fixture';process.env.ANTHROPIC_API_KEY='fixture';process.env.RESEND_API_KEY='fixture';
const specs={
'admin-users':['POST',{action:'list'}],'ai-proxy':['POST',{messages:[{role:'user',content:'fixture'}],tipo:'desconocido'}],
'get-workspace-data':['GET',null],'inbox-create':['POST',{type:'otro',title:'Fixture'}],'inbox-list':['GET',null],
'inbox-update':['POST',{mark_seen:{ids:[]}}],'monthly-email':['GET',null],
'save-company':['POST',{entity:'company',payload:company}],
'save-project':['POST',{entity:'project',payload:project,expected_updated_at:'2026-01-01T00:00:00Z'}],
'send-email':['POST',{to:['x@example.invalid'],subject:'Fixture',html:'<p>x</p>'}]};
const pct=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*p)];
for(const [name,[method,body]] of Object.entries(specs)){
 const vals=[];let bad=0;
 for(let i=0;i<100;i++){
  const req={method,headers:{authorization:name==='monthly-email'?'Bearer cron-fixture':'Bearer fixture','content-type':'application/json'},body:body?JSON.stringify(body):undefined};
  let status=200,payload;const res={status(c){status=c;return this},json(x){payload=x;return x}};
  const c0=process.cpuUsage();await handlers[name](req,res);const c=process.cpuUsage(c0);vals.push((c.user+c.system)/1000);if(status!==200)bad++;
 }
 const row={route:name,runs:100,bad,p50:+pct(vals,.5).toFixed(3),p95:+pct(vals,.95).toFixed(3),max:+Math.max(...vals).toFixed(3)};
 console.log(JSON.stringify(row));if(bad)throw new Error(name+' non-200');
}
resendCalls=0;{let status=200;const res={status(c){status=c;return this},json(x){return x}};await handlers['monthly-email']({method:'GET',headers:{authorization:'Bearer cron-fixture'}},res);console.log(JSON.stringify({cron:'monthly-email',status,simulatedSendCalls:resendCalls,realEmailSent:false}));if(status!==200||resendCalls!==1)throw new Error('cron');}
