import{readFileSync}from'node:fs';import{join}from'node:path';
import{STATUSES}from'../src/lib/constants.js';
import{computeDocumentHealth}from'../src/lib/document_health.js';
import{buildProjectDossier2027}from'../src/lib/dossier2027.js';
import{buildProjectOverviewBasic2027,buildProjectOverview2027}from'../src/lib/project_overview2027.js';
import{buildAttention2027}from'../src/lib/attention2027.js';
import{getProjectEconomics2027}from'../src/lib/economics2027.js';
import{sanitizeProjectForRole,removeSensitiveKeysDeep}from'../src/lib/data_sanitize.js';
import{filterProjectsBySociety,filterVehiclesBySociety,SOCIETY_OPTIONS}from'../src/lib/navigation2027.js';
import{getDashboardMetrics}from'../src/lib/dashboard_metrics.js';
const dir=process.argv[2],load=n=>JSON.parse(readFileSync(join(dir,n+'.json'),'utf8'));
const projects=load('projects'),vehicles=load('vehicles'),companies=load('companies'),users=load('users');
const admin={role:'admin',id:'rel01-admin',name:'Admin'},employee={role:'empleado',id:'rel01-employee',name:'Empleado'},statusIds=new Set(STATUSES.map(x=>x.id));
const financeKeys=new Set(['finance2027','cashEvents','funding','returnEvents','bondEvents','intercompany','inventoryHistoricalCost','financialCloseConfirmed','financialCloseDate']);
const allowed=new Set(['activity','alertasDescartadas','borradorTo','clienteCorreo','clienteDomicilio','clienteEmpresaId','clienteRfc','clienteTelefono','company','cotizacion','createdAt','dependencia','description','docs','empresaLicitante','fechaAclaraciones','fechaContrato','fechaFallo','fechaPropuesta','fechaPublicacion','firmas','flujo','folioProyecto','id','montoEstimado','municipio','name','nivelGobierno','notes','numLicitacion','observaciones','ocCondiciones','ocProveedor','ordenesCompra','preguntas','preparation','probability','productType','responsable','rfcCliente','status','statusHistory','tipoOperacion','tipoProcedimiento','ubicacion','updatedAt','finance2027','archived','archivedAt','archivedBy','archivedReason']);
const report={counts:{projects:projects.length,vehicles:vehicles.length,companies:companies.length,users:users.length},exceptions:[],nonFiniteOrUndefined:[],unrecognizedStatus:[],unexpectedLegacyFields:[],employeeFinancialKeys:[],navigation:{}};
const err=(id,fn,e)=>report.exceptions.push({id,fn,error:String(e?.message||e).slice(0,180)});
function scan(v,id,fn,path='root',seen=new WeakSet()){if(v===undefined){report.nonFiniteOrUndefined.push({id,fn,path,kind:'undefined'});return}if(typeof v==='number'&&!Number.isFinite(v)){report.nonFiniteOrUndefined.push({id,fn,path,kind:String(v)});return}if(!v||typeof v!=='object'||seen.has(v))return;seen.add(v);if(Array.isArray(v)){v.forEach((x,i)=>scan(x,id,fn,path+'['+i+']',seen));return}for(const[k,x]of Object.entries(v))scan(x,id,fn,path+'.'+k,seen)}
function fkeys(v,out=new Set(),seen=new WeakSet()){if(!v||typeof v!=='object'||seen.has(v))return out;seen.add(v);for(const[k,x]of Object.entries(v)){if(financeKeys.has(k))out.add(k);fkeys(x,out,seen)}return out}
projects.forEach((p,i)=>{const id=String(p?.id??('index:'+i));if(!statusIds.has(p?.status))report.unrecognizedStatus.push(id);const u=Object.keys(p||{}).filter(k=>!allowed.has(k));if(u.length)report.unexpectedLegacyFields.push({id,fields:u.sort()});const deps={vehicles,companies,inboxItems:[]};const jobs=[
['documentHealth',()=>computeDocumentHealth(p)],['dossierAdmin',()=>buildProjectDossier2027(p,{},admin)],['dossierEmployee',()=>buildProjectDossier2027(p,{},employee)],['overviewBasic',()=>buildProjectOverviewBasic2027(p)],['overviewAdmin',()=>buildProjectOverview2027(p,deps,admin)],['overviewEmployee',()=>buildProjectOverview2027(p,deps,employee)],['economicsAdmin',()=>getProjectEconomics2027(p,deps,admin)],['economicsEmployee',()=>getProjectEconomics2027(p,deps,employee)],['sanitizeEmployee',()=>sanitizeProjectForRole(p,employee)],['removeSensitiveEmployee',()=>removeSensitiveKeysDeep(p,employee)]];
for(const[name,fn]of jobs)try{const out=fn();scan(out,id,name);if(name.includes('Employee')&&(name.startsWith('sanitize')||name.startsWith('remove'))){const keys=[...fkeys(out)].sort();if(keys.length)report.employeeFinancialKeys.push({id,fn:name,keys})}}catch(e){err(id,name,e)}});
for(const society of SOCIETY_OPTIONS)try{const ps=filterProjectsBySociety(projects,society),vs=filterVehiclesBySociety(vehicles,projects,society);report.navigation[society]={projects:ps.length,vehicles:vs.length}}catch(e){err('GLOBAL','navigation:'+society,e)}
try{scan(getDashboardMetrics(projects,vehicles),'GLOBAL','dashboardMetrics')}catch(e){err('GLOBAL','dashboardMetrics',e)}
for(const[user,label]of[[admin,'attentionAdmin'],[employee,'attentionEmployee']])try{scan(buildAttention2027({projects,companies,inboxItems:[],profiles:[user],user,now:new Date('2026-12-17T12:00:00Z')}),'GLOBAL',label)}catch(e){err('GLOBAL',label,e)}
for(const k of['exceptions','nonFiniteOrUndefined','unrecognizedStatus','unexpectedLegacyFields','employeeFinancialKeys'])report[k]=report[k].filter((x,i,a)=>a.findIndex(y=>JSON.stringify(y)===JSON.stringify(x))===i);
console.log(JSON.stringify(report,null,2));
