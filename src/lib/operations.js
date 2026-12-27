import {businessDaysUntil,formatBusinessDate} from './business_dates.js';
import {PROJECT_DATE_FIELDS,pendingMilestone} from './date_alerts.js';
import {orderSignalsForLens} from './attention2027.js';
import {getDashboardMetrics} from './dashboard_metrics.js';
import {getProjectEconomics2027,economicsExecutive2027} from './economics2027.js';
import {projectSociety} from './navigation2027.js';
import {getPermissions} from './permissions.js';
import {isMetricRecord} from './project_groups.js';
import {ocEsPendiente} from './oc_estado.js';
import {statusLabelV2} from './project_status_v2.js';
import {calcCotizacion} from './calc.js';
import {projectionRatioV2} from './quote_profit_v2.js';

export const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
export const normalizeSearch=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function matches(row,query){
 const fields=[row.title,row.detail,row.owner,row.society,row.label,row.projectName,row.folio,row.client,row.reference,...(row.aliases||[])];
 const text=normalizeSearch(fields.join(' '));
 return normalizeSearch(query).split(/\s+/).every(word=>text.includes(word));
}
const labels={decision:'Decidir',authorization:'Autorización',stalled:'Bloqueo',date_alert:'Vencimiento',company_doc:'Vigencia',doc_health:'Documento',finance_followup:'Cobranza',delivery:'Entrega',purchase:'Compra',task:'Seguimiento'};
const priorities={stalled:5,decision:4,authorization:3,task:1};
function keyOf(s){
 const source=s.source||{};
 if(source.type==='inbox')return 'inbox:'+source.ref;
 if(source.type==='company_doc')return s.id;
 const milestone=source.type==='project_status'&&source.ref?.startsWith('fecha')?source.ref.split('|')[0]:s.field;
 return JSON.stringify([s.projectId,milestone?'date':source.type,milestone||source.ref||s.id]);
}
function indexed(rows,by){
 const map=new Map();
 for(const row of rows){const key=by(row);if(!map.has(key))map.set(key,[]);map.get(key).push(row);}
 return map;
}
const projectFields=p=>({projectId:p.id,projectName:p.name,folio:p.folioProyecto,client:p.dependencia,
 aliases:Array.isArray(p.historicalNamesV2)?p.historicalNamesV2:[],reference:p.numLicitacion,society:projectSociety(p)});
export function projectRow(p,section='general'){
 return {...projectFields(p),key:p.id,title:p.name||p.folioProyecto||p.id,label:statusLabelV2(p.status),
  owner:p.responsable||p.responsableNombre,detail:[p.folioProyecto,p.dependencia,p.tipoOperacion].filter(Boolean).join(' · '),
  action:{view:'project_detail',projId:p.id,section}};
}
export function operationsModel({projects=[],vehicles=[],inboxItems=[],signals=[],work=[],profiles=[],user,lens,now=new Date()}){
 const metrics=getDashboardMetrics(projects,vehicles);
 const list=metrics.projects,byId=new Map(list.map(p=>[p.id,p]));
 const units=indexed(vehicles.filter(isMetricRecord),v=>v.projectId||v.project_id);
 const requests=indexed(inboxItems,i=>i.project_id);
 const people=new Map(profiles.filter(x=>x.email).map(x=>[x.email.toLowerCase(),x.name]));
 const visible=new Map();
 function add(s){
  const p=byId.get(s.projectId);
  if((s.projectId&&!p&&s.source?.type!=='inbox')||s.roleScope==='admin'&&user?.role!=='admin')return;
  const key=keyOf(s),old=visible.get(key);
  const mine=!!old?.mine||!!s.mine;
  if(old&&(priorities[old.kind]||2)>=(priorities[s.kind]||2)){old.mine=mine;return;}
  const owner=s.person||s.waitingOn||p?.responsable||p?.responsableNombre;
  const label=s.cause?.startsWith('Ciclo histórico')?'Revisar ciclo':labels[s.kind]||s.bucket||'Revisar';
  const title=s.title?.replace(p?.name+' — ','')||label;
  const detail=p?.name&&p.name!==title?p.name:s.cause;
  visible.set(key,{...s,...(p?projectFields(p):{}),key,mine,label,title,detail,
    owner:people.get(String(owner).toLowerCase())||owner,days:businessDaysUntil(s.dueDate,now)});
 }
 for(const s of signals)add(s);
 for(const s of work)add({...s,id:s.key,kind:'task',mine:true,severity:'medium'});
 for(const p of metrics.activeProjects){
  // Las alertas inmediatas siguen limitadas a 7 días. Completar los días 8–30.
  for(const [label,field] of PROJECT_DATE_FIELDS){
   const date=p[field],days=businessDaysUntil(date,now);
   if(days===null||days<=7||days>30||p.alertasDescartadas?.includes(label+'|'+date)||!pendingMilestone(p,field))continue;
   add({projectId:p.id,kind:'date_alert',field,id:p.id+field,severity:'low',title:label,dueDate:date,person:p.responsable,
    source:{type:'project_date',ref:label+'|'+date},action:projectRow(p).action});
  }
  const ctx={projectFirmas:p.firmas||[],inboxItems:requests.get(p.id)||[]};
  for(const oc of p.ordenesCompra||[]){
   if(!ocEsPendiente(oc,ctx))continue;
   add({projectId:p.id,id:'purchase:'+p.id+oc.id,kind:'purchase',severity:'medium',person:p.responsable,
    title:'Revisar OC '+(oc.folio||oc.id),source:{type:'oc',ref:oc.id},action:projectRow(p,'expediente').action});
  }
 }
 const deliveries=[];
 for(const p of [...metrics.groups.ganadas,...metrics.groups.ejecucion,...metrics.groups.cobradas]){
  const vs=units.get(p.id)||[];
  const pending=vs.filter(v=>!v.actaEntrega?.fechaEntrega).length;
  const mismatch=vs.filter(v=>!!v.actaEntrega?.fechaEntrega!==['Entregada','Cobrada'].includes(v.statusEntrega)).length;
  if(!pending&&!mismatch)continue;
  const row={...projectRow(p,'entregas'),pending,mismatch,detail:pending+' de '+vs.length+' sin acta'+(mismatch?' · '+mismatch+' con estado y acta en conflicto':'')};
  deliveries.push(row);
  add({projectId:p.id,id:'delivery:'+p.id,kind:'delivery',severity:mismatch?'high':'medium',person:p.responsable,title:row.detail,source:{type:'delivery',ref:p.id},action:row.action});
 }
 const rows=orderSignalsForLens([...visible.values()],lens,user,now);
 const agenda=rows.filter(s=>s.days!==null).sort((a,b)=>a.days-b.days);
 return {metrics,rows,agenda,deliveries,units};
}

export function financeSummary(projects,units,user){
 if(!getPermissions(user).verEconomia||user?.role!=='admin'||user.active===false)return [];
 const rows=projects.filter(isMetricRecord).map(p=>{
  const row=projectRow(p,'economia');
  try{
   const e=economicsExecutive2027(getProjectEconomics2027(p,{vehicles:units.get(p.id)||[]},user));
   const quote=p.cotizacion;
   const projected=e?.ventaProyectada?.source?.startsWith('calcCotizacion')?calcCotizacion(quote).utilNeta:null;
   return {...row,...e,projected:{value:projected,note:projected==null?'Sin cotización calculable':'Supuesto interno de IVA '+(projectionRatioV2(quote)*100)+' %'}};
  }catch{return {...row,error:'Revisar los datos de origen'};}
 });
 return [['costosComprometidos','OC comprometidas','Con IVA'],['cuentasPorCobrar','Por cobrar','Sin IVA'],
  ['cuentasPorPagar','Por pagar','Sin IVA'],['projected','Utilidad proyectada','Supuesto interno de IVA por cotización']].map(([key,title,detail])=>{
   let cents=0,count=0;
   const items=rows.map(r=>{
    const line=r[key],value=line?.value;
    if(Number.isFinite(value)){cents+=Math.round(value*100);count++;}
    return {...r,label:Number.isFinite(value)?money.format(value):'Sin dato',detail:r.error||line?.note||detail};
   });
   return {key,title,detail,items,total:count?cents/100:null,count};
  });
}
export const dueLabel=s=>s.days==null?'Sin fecha':s.days===0?'Hoy':s.days===1?'Mañana':formatBusinessDate(s.dueDate);
