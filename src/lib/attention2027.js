import {isOcSignerV2,ocSigningRowsV2,linkedOCV2} from './oc_v2.js';
// LP-2027-DEV-002 iteración 2 — capa pura de lectura derivada. Nunca escribe.
import { FINAL_STATUS, STATUSES } from './constants.js';
import { computeDocumentHealth } from './document_health.js';
import { pendingMilestone, getProjectDateAlerts, daysUntilAt } from './date_alerts.js';
import { estadoOperativoOC } from './oc_estado.js';
import { projectSociety } from './navigation2027.js';
import { ATTENTION_THRESHOLDS } from './attention_thresholds.js';
import { isExclusiveApproverV2, SINGLE_APPROVAL_POLICY_V2 } from './authorizers2027.js';
import { isAuthorizationInbox2027, isCurrentAuthorizationItem2027 } from './authorization_workflow2027.js';

const APPROVAL_TYPES=new Set(['proyecto_nuevo','aprobar_precio','aprobar_factura_proveedor','cotizacion_revision','revisar_documento','duda_admin','autorizar_participacion','validar_oferta_financiera','aprobar_oferta']);
const APPROVAL_ACTIONS=new Set(['aprobar','revisar','confirmar','firmar']);
const AUTHORIZE_TYPES=new Set(['proyecto_nuevo','aprobar_precio','aprobar_factura_proveedor','autorizar_participacion','validar_oferta_financiera','aprobar_oferta']);
const AUTHORIZE_ACTIONS=new Set(['aprobar','firmar']);
const REVIEW_TYPES=new Set(['cotizacion_revision','revisar_documento','documento_cargado','duda_admin']);
const REVIEW_ACTIONS=new Set(['revisar','comentar','confirmar']);
const CLOSED_INBOX=new Set(['cerrado','aprobado','rechazado','revisado','cambios_solicitados']);
const WORK_CLOSED_INBOX=new Set(['cerrado','aprobado','revisado']);
const SEV={critical:0,high:1,medium:2,low:3};
const PRI={urgente:0,alta:1,media:2,baja:3};
const STATUS_RANK=Object.fromEntries(STATUSES.map((s,i)=>[s.id,i]));
const STATUS_LABEL=Object.fromEntries(STATUSES.map(s=>[s.id,s.label]));
const DAY=86400000;
export const WORK_BUCKETS=Object.freeze(['Autorizar','Revisar','Hacer','Esperando respuesta','Delegado']);

const clean=v=>typeof v==='string'?v.trim():'';
const lower=v=>clean(v).toLowerCase();
const time=v=>{
  if(!v) return null;
  const normalized=typeof v==='string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(v)?v.replace(' ','T'):v;
  const t=new Date(normalized).getTime();
  return Number.isFinite(t)?t:null;
};
const ageDays=(v,now)=>{const a=time(v),b=time(now);return a===null||b===null?null:Math.max(0,Math.floor((b-a)/DAY));};
const open=i=>!CLOSED_INBOX.has(i?.status);
const openForWork=i=>!WORK_CLOSED_INBOX.has(i?.status);

export function sameIdentity(value,person) {
  const v=clean(value);
  if(!v||!person) return false;
  if(person.email && v.toLowerCase()===clean(person.email).toLowerCase()) return true;
  return !!person.name && v===clean(person.name);
}

export function isApprovalInbox(item) {
  return !!item && (APPROVAL_TYPES.has(item.type) || APPROVAL_ACTIONS.has(lower(item?.data?.accionSolicitada)));
}

function signal(x) {
  return {
    id:x.id, kind:x.kind, field:x.field, society:x.society??null,
    ...(x.projectId?{projectId:x.projectId}:{}),
    ...(x.projectName?{projectName:x.projectName}:{}),
    title:x.title||'Asunto', cause:x.cause||'Dato de origen disponible.',
    source:x.source,
    ...(x.person?{person:x.person}:{}),
    ...(x.since?{since:x.since}:{}),
    ...(x.dueDate?{dueDate:x.dueDate}:{}),
    severity:x.severity||'medium',
    ...(x.waitingOn?{waitingOn:x.waitingOn}:{}),
    roleScope:x.roleScope||'all',
    ...(x.inboxPriority?{inboxPriority:x.inboxPriority}:{}),
    action:x.action
  };
}
const pAction=(id,tab='resumen')=>({view:'project_detail',projId:id,projTab:tab});
const companySociety=c=>{
  const vals=[c?.name,c?.razonSocial].map(v=>clean(v).toUpperCase()).filter(Boolean);
  const r=vals.filter(v=>v==='BROKING'||v==='SATHRI');
  return r[0]||null;
};
const projectPerson=p=>clean(p?.responsable)||clean(p?.responsableNombre)||undefined;
const projectById=(projects,id)=>(projects||[]).find(p=>p.id===id);
const statusLabel=id=>STATUS_LABEL[id]||id||'Sin estatus';

export function selectDateSignals(projects=[],now=new Date()) {
  return (projects||[]).filter(p=>!FINAL_STATUS.includes(p.status)).flatMap(p =>
    getProjectDateAlerts(p,{now}).filter(a=>pendingMilestone(p,a.field)).map(a=>signal({
      id:'A1:'+p.id+':'+a.label+':'+a.date,kind:'date_alert',society:projectSociety(p),projectId:p.id,projectName:p.name,
      title:(p.name||p.id)+' — '+a.label,
      cause:a.days<0?a.label+' venció el '+a.date+' ('+(-a.days)+' día(s) atrás).':
        a.days===0?a.label+' vence hoy ('+a.date+').':a.label+' vence en '+a.days+' día(s), el '+a.date+'.',
      field:a.field,source:{type:'project_date',ref:a.label+'|'+a.date},person:projectPerson(p),dueDate:a.date,
      severity:a.level==='r'?'critical':'medium',action:pAction(p.id,'resumen')
    }))
  );
}

export function selectDocumentHealthSignals(projects=[]) {
  const out=[];
  (projects||[]).filter(p=>!FINAL_STATUS.includes(p.status)).forEach(p=>{
    const h=p.documentHealth||computeDocumentHealth(p);
    (h?.pendientes||[]).filter(i=>i.severidad==='CRITICO'||i.severidad==='PENDIENTE').forEach(i=>out.push(signal({
      id:'A2:'+p.id+':'+i.key,kind:'doc_health',society:projectSociety(p),projectId:p.id,projectName:p.name,
      title:(p.name||p.id)+' — '+i.label,cause:'Salud documental reporta '+i.severidad+': falta '+i.label+'.',
      source:{type:'doc_health',ref:i.key,severity:i.severidad},person:projectPerson(p),
      severity:i.severidad==='CRITICO'?'critical':'high',action:pAction(p.id,'docs')
    })));
  });
  return out;
}

export function selectCompanyDocSignals(companies=[],now=new Date()) {
  const out=[];
  (companies||[]).forEach(c=>(c.baseDocs||[]).forEach(d=>{
    if(!d?.expirationDate) return;
    const days=daysUntilAt(d.expirationDate,now);
    if(days===null||days>30) return;
    out.push(signal({
      id:'A3:'+c.id+':'+(d.id||d.name)+':'+d.expirationDate,kind:'company_doc',society:companySociety(c),
      title:(c.name||c.razonSocial||'Empresa')+' — '+(d.name||d.id||'Documento'),
      cause:days<0?'Documento corporativo vencido desde '+d.expirationDate+'.':
        days===0?'Documento corporativo vence hoy ('+d.expirationDate+').':'Documento corporativo vence en '+days+' día(s), el '+d.expirationDate+'.',
      source:{type:'company_doc',ref:d.id||d.name||d.expirationDate},dueDate:d.expirationDate,
      severity:days<0?'critical':days<=7?'high':'medium',action:{view:'companies',companyId:c.id}
    }));
  }));
  return out;
}

export function selectUserDecisions(inboxItems=[],user,projects=[]) {
  if(!user) return [];
  const inbox=(inboxItems||[]).filter(i=>{
    if(linkedOCV2(projects,i))return false;
    if(!open(i)||!isApprovalInbox(i)) return false;
    if(isAuthorizationInbox2027(i)&&!isCurrentAuthorizationItem2027(i,inboxItems)) return false;
    const assigned=clean(i.assigned_to);
    if(i.type==='proyecto_nuevo'||isAuthorizationInbox2027(i))return isExclusiveApproverV2(user);
    return assigned?sameIdentity(assigned,user):user.role==='admin';
  }).map(i=>{
    const p=projectById(projects,i.project_id);
    return signal({
      id:'D1:'+i.id,kind:'decision',society:p?projectSociety(p):null,projectId:i.project_id||undefined,projectName:p?.name,
      title:i.title||i.data?.proyectoNombre||'Decisión pendiente',
      cause:isAuthorizationInbox2027(i)&&i.type!=='autorizar_participacion'&&i.data?.approvalPolicy!==SINGLE_APPROVAL_POLICY_V2?'Ciclo histórico pendiente de revisión V-11; no se decide automáticamente.':'Inbox abierto solicita '+(clean(i.data?.accionSolicitada)||i.type)+'; estatus '+i.status+'.',
      source:{type:'inbox',ref:i.id},person:i.assigned_to||user.email||user.name,since:i.updated_at||i.created_at,
      dueDate:i.data?.dueDate||undefined,severity:i.data?.prioridad==='urgente'?'critical':'high',
      roleScope:user.role==='admin'?'admin':'self',inboxPriority:i.data?.prioridad,action:{view:'inbox',inboxId:i.id}
    });
  });
  const ocRows=isOcSignerV2(user)?ocSigningRowsV2(projects).map(({project:p,oc})=>signal({id:'D1:oc:'+p.id+':'+oc.id,kind:'decision',society:projectSociety(p),projectId:p.id,projectName:p.name,title:(p.name||p.id)+' — OC '+(oc.folio||oc.id),cause:'OC en Firma; requiere firma autorizada.',source:{type:'oc',ref:oc.id},since:oc.fecha,severity:'high',roleScope:'admin',action:{view:'firmas',projId:p.id}})):[];
  return [...inbox,...ocRows];
}

const waitingInbox=i=>clean(i.assigned_to)||clean(i.data?.firmanteEmail)||(isApprovalInbox(i)?'Administración':'No identificado');

export function selectWaitingAuthorizations(projects=[],inboxItems=[],user) {
  if(user?.role!=='admin') return [];
  const out=[];
  (inboxItems||[]).forEach(i=>{
    if(linkedOCV2(projects,i))return;
    const firma=i.type==='firma_documento'&&!['cerrado','rechazado'].includes(i.status)&&['pendiente_firma','firmado'].includes(i.data?.firmaStatus);
    const approval=open(i)&&isApprovalInbox(i)&&(!isAuthorizationInbox2027(i)||isCurrentAuthorizationItem2027(i,inboxItems));
    if(!firma&&!approval) return;
    const p=projectById(projects,i.project_id);
    out.push(signal({
      id:'D2:inbox:'+i.id,kind:'authorization',society:p?projectSociety(p):null,projectId:i.project_id||undefined,projectName:p?.name,
      title:i.title||i.data?.proyectoNombre||'Autorización pendiente',
      cause:firma?'Firma de Inbox en estado '+i.data.firmaStatus+'; falta cierre del flujo.':'Inbox de aprobación continúa en estado '+i.status+'.',
      source:{type:'inbox',ref:i.id},waitingOn:waitingInbox(i),since:i.updated_at||i.created_at,dueDate:i.data?.dueDate||undefined,
      severity:'high',roleScope:'admin',inboxPriority:i.data?.prioridad,action:{view:'inbox',inboxId:i.id}
    }));
  });
  (projects||[]).forEach(p=>{
    (p.firmas||[]).filter(f=>['en_aprobacion','en_firma','en_visto'].includes(f.estatus)).forEach(f=>{
      const who=clean(f.responsable?.email)||clean(f.responsable?.nombre)||clean(f.responsableNombre)||'No identificado';
      out.push(signal({
        id:'D2:firma:'+p.id+':'+f.id,kind:'authorization',society:projectSociety(p),projectId:p.id,projectName:p.name,
        title:(p.name||p.id)+' — '+(f.titulo||'Firma'),cause:'Firma antigua continúa en estado '+f.estatus+'.',
        source:{type:'firma',ref:f.id},person:who,waitingOn:who,since:f.fechaCreacion,severity:'high',roleScope:'admin',
        action:{view:'firmas',projId:p.id}
      }));
    });
    const ctx={projectFirmas:p.firmas||[],inboxItems:(inboxItems||[]).filter(i=>i.project_id===p.id)};
    (p.ordenesCompra||[]).forEach(oc=>{
      if(estadoOperativoOC(oc,ctx)!=='en_firma') return;
      const item=ctx.inboxItems.find(i=>i.data?.ocId===oc.id||(!i.data?.ocId&&i.data?.documentoFolio===oc.folio));
      const who=oc.ocStateV2?'Firmantes autorizados':item?waitingInbox(item):clean(oc.firmanteEmail)||clean(oc.responsableEmail)||'No identificado';
      out.push(signal({
        id:'D2:oc:'+p.id+':'+oc.id,kind:'authorization',society:projectSociety(p),projectId:p.id,projectName:p.name,
        title:(p.name||p.id)+' — OC '+(oc.folio||oc.id),cause:'Orden de compra en estado operativo en_firma.',
        source:{type:'oc',ref:oc.id},waitingOn:who,since:oc.fecha,severity:'high',roleScope:'admin',action:pAction(p.id,'docs')
      }));
    });
  });
  return out;
}

// C1: "detenida" solo nace de un hecho explícito ya guardado.
// La antigüedad se muestra como contexto, NUNCA decide la clasificación.
export function selectStalledSignals(projects=[],inboxItems=[],now=new Date()) {
  const out=[];
  (inboxItems||[]).forEach(i=>{
    if(!['cambios_solicitados','rechazado'].includes(i.status)) return;
    const p=projectById(projects,i.project_id);
    const age=ageDays(i.updated_at||i.created_at,now);
    out.push(signal({
      id:'S1:'+i.id,kind:'stalled',society:p?projectSociety(p):null,projectId:i.project_id||undefined,projectName:p?.name,
      title:i.title||i.data?.proyectoNombre||'Inbox detenido',
      cause:'Inbox en '+i.status+(age===null?'.':' · sin movimiento hace '+age+' día(s).'),
      source:{type:'inbox',ref:i.id},person:i.assigned_to||i.created_by||undefined,since:i.updated_at||i.created_at,
      dueDate:i.data?.dueDate||undefined,severity:'critical',inboxPriority:i.data?.prioridad,action:{view:'inbox',inboxId:i.id}
    }));
  });
  (projects||[]).filter(p=>!FINAL_STATUS.includes(p.status)).forEach(p=>{
    (p.firmas||[]).filter(f=>f.estatus==='rechazado').forEach(f=>{
      const who=clean(f.creadoPor?.email)||clean(f.creadoPor?.nombre)||clean(f.responsable?.email)||clean(f.responsable?.nombre)||clean(f.responsableNombre)||undefined;
      const age=ageDays(f.fechaCreacion,now);
      out.push(signal({
        id:'S2:'+p.id+':'+f.id,kind:'stalled',society:projectSociety(p),projectId:p.id,projectName:p.name,
        title:(p.name||p.id)+' — '+(f.titulo||'Firma rechazada'),
        cause:'Firma antigua rechazada'+(age===null?'.':' · creada hace '+age+' día(s).'),
        source:{type:'firma',ref:f.id},person:who,since:f.fechaCreacion,severity:'critical',action:{view:'firmas',projId:p.id}
      }));
    });
    [
      ['fechaAclaraciones','aclaraciones','Aclaraciones'],
      ['fechaPropuesta','presentada','Propuesta'],
      ['fechaFallo','ganada','Fallo'],
      ['fechaContrato','contrato','Contrato']
    ].forEach(([field,expected,label])=>{
      const date=p[field];
      const days=date?daysUntilAt(date,now):null;
      if(days===null||days>=0) return;
      const actual=STATUS_RANK[p.status],need=STATUS_RANK[expected];
      if(actual===undefined||need===undefined||actual>=need) return;
      out.push(signal({
        id:'S3:'+p.id+':'+field,kind:'stalled',society:projectSociety(p),projectId:p.id,projectName:p.name,
        title:(p.name||p.id)+' — '+(field==='fechaFallo'?'Fallo vencido: actualizar estado':label+' vencida sin avance'),
        cause:'Fecha de '+label.toLowerCase()+' vencida el '+date+' · estatus: '+statusLabel(p.status)+'.',
        source:{type:'project_status',ref:field+'|'+p.status},person:projectPerson(p),dueDate:date,severity:'critical',action:pAction(p.id,'resumen')
      }));
    });
  });
  return out;
}

export function selectFinanceSignals(projects=[],user) {
  if(user?.role!=='admin') return [];
  return (projects||[]).filter(p=>p.status==='facturado').map(p=>signal({
    id:'F:'+p.id,kind:'finance_followup',society:projectSociety(p),projectId:p.id,projectName:p.name,
    title:(p.name||p.id)+' — seguimiento de cobro',cause:'Estatus actual: facturado; aún no está cobrado.',
    source:{type:'project_status',ref:'status|facturado'},person:projectPerson(p),severity:'medium',roleScope:'admin',action:pAction(p.id,'resumen')
  }));
}

export function sortSignals(signals=[],now=new Date()) {
  return [...signals].sort((a,b)=>{
    const s=(SEV[a.severity]??9)-(SEV[b.severity]??9);
    if(s) return s;
    const ad=a.dueDate?daysUntilAt(a.dueDate,now):null,bd=b.dueDate?daysUntilAt(b.dueDate,now):null;
    const av=ad!==null&&ad<0,bv=bd!==null&&bd<0;
    if(av!==bv) return av?-1:1;
    if(ad!==null||bd!==null){
      if(ad===null) return 1;
      if(bd===null) return -1;
      if(ad!==bd) return ad-bd;
    }
    const p=(PRI[a.inboxPriority]??9)-(PRI[b.inboxPriority]??9);
    return p||String(a.id).localeCompare(String(b.id));
  });
}

export function filterSignalsBySociety(signals=[],society='Global') {
  if(!society||society==='Global') return [...signals];
  if(society==='Sin clasificar') return (signals||[]).filter(s=>s.society===null);
  return (signals||[]).filter(s=>s.society===society);
}
export function signalBelongsToPerson(s,person){return sameIdentity(s?.person,person);}

export function orderSignalsForLens(signals=[],lens='Dirección',user,now=new Date()) {
  const rankByLens={
    'Dirección':['decision','authorization','stalled','date_alert','company_doc','doc_health','finance_followup'],
    'Finanzas':['decision','authorization','finance_followup','date_alert','stalled','company_doc','doc_health'],
    'Comercial':['decision','authorization','date_alert','stalled','doc_health','company_doc','finance_followup'],
    'Operación':['decision','authorization','doc_health','stalled','company_doc','date_alert','finance_followup'],
  };
  const order=rankByLens[lens]||rankByLens['Dirección'];
  const base=sortSignals(signals,now);
  return base.sort((a,b)=>{
    const aMust=a.kind==='decision'||a.kind==='authorization'||signalBelongsToPerson(a,user);
    const bMust=b.kind==='decision'||b.kind==='authorization'||signalBelongsToPerson(b,user);
    if(aMust!==bMust) return aMust?-1:1;
    const ar=order.indexOf(a.kind),br=order.indexOf(b.kind);
    const av=ar<0?99:ar,bv=br<0?99:br;
    return av-bv;
  });
}

function identityResolver(profiles=[]) {
  return value=>{
    const v=clean(value);
    if(!v) return 'Sin asignar';
    const byEmail=(profiles||[]).find(p=>p.email&&v.toLowerCase()===clean(p.email).toLowerCase());
    if(byEmail) return byEmail.name||byEmail.email;
    const byName=(profiles||[]).find(p=>p.name&&v===clean(p.name));
    return byName?(byName.name||byName.email):'No identificado';
  };
}
export function selectTeamLoad(projects=[],inboxItems=[],profiles=[]) {
  const resolve=identityResolver(profiles),rows=new Map();
  const ensure=k=>{if(!rows.has(k)) rows.set(k,{person:k,projects:0,inboxAssigned:0,createdWaiting:0,signatures:0,total:0});return rows.get(k);};
  (profiles||[]).forEach(p=>ensure(p.name||p.email));
  (projects||[]).forEach(p=>{
    ensure(resolve(projectPerson(p))).projects++;
    (p.firmas||[]).filter(f=>f.estatus!=='completado').forEach(f=>{
      const v=clean(f.responsable?.email)||clean(f.responsable?.nombre)||clean(f.responsableNombre);
      ensure(resolve(v)).signatures++;
    });
  });
  (inboxItems||[]).forEach(i=>{
    if(openForWork(i)&&i.assigned_to) ensure(resolve(i.assigned_to)).inboxAssigned++;
    if(i.created_by&&openForWork(i)) ensure(resolve(i.created_by)).createdWaiting++;
  });
  const out=[...rows.values()];
  out.forEach(r=>{r.total=r.projects+r.inboxAssigned+r.createdWaiting+r.signatures;});
  return out.sort((a,b)=>b.total-a.total||a.person.localeCompare(b.person));
}

function workItem(x){
  return {
    key:x.key,field:x.field,bucket:x.bucket,society:x.society??null,title:x.title||'Asunto',cause:x.cause||'Dato de origen disponible.',
    ...(x.projectId?{projectId:x.projectId}:{}),...(x.projectName?{projectName:x.projectName}:{}),
    source:x.source,action:x.action,
    ...(x.since?{since:x.since}:{}),...(x.dueDate?{dueDate:x.dueDate}:{}),
    ...(x.waitingOn?{waitingOn:x.waitingOn}:{}),...(x.inboxPriority?{inboxPriority:x.inboxPriority}:{})
  };
}
const bucketRank=Object.fromEntries(WORK_BUCKETS.map((b,i)=>[b,i]));
const otherPerson=(value,user)=>clean(value)&&!sameIdentity(value,user);
const creatorOf=f=>clean(f?.creadoPor?.email)||clean(f?.creadoPor?.nombre);
const responsibleOf=f=>clean(f?.responsable?.email)||clean(f?.responsable?.nombre)||clean(f?.responsableNombre);
const addUnique=(map,item)=>{
  const old=map.get(item.key);
  if(!old||(bucketRank[item.bucket]??99)<(bucketRank[old.bucket]??99)) map.set(item.key,item);
};

export function buildWorkQueue2027({projects=[],inboxItems=[],user,now=new Date()}={}) {
  if(!user) return {items:[],buckets:Object.fromEntries(WORK_BUCKETS.map(b=>[b,[]])),upcoming:[],count:0};
  const map=new Map(),isAdmin=user.role==='admin';

  (inboxItems||[]).filter(i=>openForWork(i)&&(!isAuthorizationInbox2027(i)||isCurrentAuthorizationItem2027(i,inboxItems))).forEach(i=>{
    if(linkedOCV2(projects,i))return;
    const p=projectById(projects,i.project_id),society=p?projectSociety(p):null;
    const exclusive=i.type==='proyecto_nuevo'||isAuthorizationInbox2027(i);
    const assigned=exclusive?isExclusiveApproverV2(user):sameIdentity(i.assigned_to,user),unassignedAdmin=!exclusive&&!clean(i.assigned_to)&&isAdmin;
    const created=sameIdentity(i.created_by,user),assignedOther=otherPerson(i.assigned_to,user);
    const action=lower(i.data?.accionSolicitada),firmaStatus=i.data?.firmaStatus;
    const base={
      key:'inbox:'+i.id,society,projectId:i.project_id||undefined,projectName:p?.name,
      title:i.title||i.data?.proyectoNombre||'Inbox',source:{type:'inbox',ref:i.id},
      since:i.updated_at||i.created_at,dueDate:i.data?.dueDate||undefined,inboxPriority:i.data?.prioridad,
      action:{view:'inbox',inboxId:i.id}
    };

    const returned=(i.status==='cambios_solicitados'||i.status==='rechazado');
    if(isAuthorizationInbox2027(i)&&i.type!=='autorizar_participacion'&&i.data?.approvalPolicy!==SINGLE_APPROVAL_POLICY_V2&&assigned&&!returned){
      addUnique(map,workItem({...base,bucket:'Revisar',cause:'Ciclo histórico pendiente de revisión V-11; no autorizar automáticamente.'}));return;
    }
    const authorizeNormal=!returned&&(assigned||unassignedAdmin)&&(AUTHORIZE_TYPES.has(i.type)||AUTHORIZE_ACTIONS.has(action));
    const authorizeFirma=i.type==='firma_documento'&&!returned&&(
      (firmaStatus==='pendiente_firma'&&assigned) ||
      (firmaStatus==='firmado'&&isAdmin&&(assigned||!clean(i.assigned_to)))
    );
    if(authorizeNormal||authorizeFirma){
      addUnique(map,workItem({...base,bucket:'Autorizar',cause:'Requiere '+(action||i.type)+'; estatus '+i.status+'.'}));
      return;
    }

    if(!returned&&(assigned||unassignedAdmin)&&(REVIEW_TYPES.has(i.type)||REVIEW_ACTIONS.has(action))){
      addUnique(map,workItem({...base,bucket:'Revisar',cause:'Requiere '+(action||i.type)+'; estatus '+i.status+'.'}));
      return;
    }

    if((assigned&&action==='corregir')||(created&&i.status==='cambios_solicitados')){
      addUnique(map,workItem({...base,bucket:'Hacer',cause:i.status==='cambios_solicitados'?'Cambios solicitados en un asunto creado por ti.':'Te asignaron una corrección.'}));
      return;
    }

    if(created&&(assignedOther||(!clean(i.assigned_to)&&!isAdmin))){
      const waiting=i.type==='firma_documento'||i.status==='en_revision';
      if(waiting){
        addUnique(map,workItem({...base,bucket:'Esperando respuesta',waitingOn:clean(i.assigned_to)||'Administración',cause:'Creado por ti y actualmente depende de '+(clean(i.assigned_to)||'Administración')+'.'}));
      }else{
        addUnique(map,workItem({...base,bucket:'Delegado',waitingOn:clean(i.assigned_to)||'No identificado',cause:'Delegado por ti a '+(clean(i.assigned_to)||'No identificado')+'; sigue abierto.'}));
      }
    }
  });

  (projects||[]).forEach(p=>{
    const society=projectSociety(p);
    (p.firmas||[]).filter(f=>f.estatus!=='completado').forEach(f=>{
      const key='firma:'+p.id+':'+f.id,creator=creatorOf(f),responsible=responsibleOf(f);
      const base={key,society,projectId:p.id,projectName:p.name,title:(p.name||p.id)+' — '+(f.titulo||'Firma'),source:{type:'firma',ref:f.id},since:f.fechaCreacion,action:{view:'firmas',projId:p.id}};
      if(f.estatus==='rechazado'&&(sameIdentity(creator,user)||(!creator&&sameIdentity(responsible,user)))){
        addUnique(map,workItem({...base,bucket:'Hacer',cause:'Firma rechazada y devuelta a tu cargo.'}));
        return;
      }
      if(f.estatus==='en_aprobacion'&&isAdmin){
        addUnique(map,workItem({...base,bucket:'Autorizar',cause:'Firma antigua espera aprobación.'}));
        return;
      }
      if(f.estatus==='en_firma'&&sameIdentity(responsible,user)){
        addUnique(map,workItem({...base,bucket:'Autorizar',cause:'Documento aprobado que requiere tu firma.'}));
        return;
      }
      if(f.estatus==='en_visto'&&isAdmin){
        addUnique(map,workItem({...base,bucket:'Autorizar',cause:'Documento firmado que requiere visto final.'}));
        return;
      }
      if(sameIdentity(creator,user)){
        addUnique(map,workItem({...base,bucket:'Esperando respuesta',waitingOn:responsible||'Administración',cause:'Firma iniciada por ti y pendiente en un paso ajeno.'}));
      }
    });

    const pResponsible=projectPerson(p);
    if(sameIdentity(pResponsible,user)){
      const matters=[
        ...selectDateSignals([p],now),
        ...selectDocumentHealthSignals([p])
      ];
      matters.forEach(s=>addUnique(map,workItem({
        key:'signal:'+s.id,field:s.field,bucket:'Hacer',society:s.society,projectId:p.id,projectName:p.name,title:s.title,cause:s.cause,
        source:s.source,since:s.since,dueDate:s.dueDate,action:s.action
      })));
    }

    if(isAdmin&&pResponsible&&!sameIdentity(pResponsible,user)){
      const associated=(inboxItems||[]).filter(i=>i.project_id===p.id&&openForWork(i));
      const alreadyRepresented=associated.some(i=>sameIdentity(i.created_by,user));
      if(associated.length&&!alreadyRepresented){
        addUnique(map,workItem({
          key:'project-delegated:'+p.id,bucket:'Delegado',society,projectId:p.id,projectName:p.name,title:p.name||p.id,
          cause:'Proyecto responsable: '+pResponsible+' · existe '+associated.length+' pendiente(s) abierto(s) asociado(s).',
          source:{type:'project_status',ref:'responsable'},waitingOn:pResponsible,action:pAction(p.id,'resumen')
        }));
      }
    }

    const ctx={projectFirmas:p.firmas||[],inboxItems:(inboxItems||[]).filter(i=>i.project_id===p.id)};
    (p.ordenesCompra||[]).forEach(oc=>{
      if(estadoOperativoOC(oc,ctx)!=='en_firma') return;
      const matched=ctx.inboxItems.find(i=>i.data?.ocId===oc.id||(!i.data?.ocId&&i.data?.documentoFolio===oc.folio));
      if(matched&&!oc.ocStateV2) return; // legacy solamente; OC V2 es fuente única
      const signer=clean(oc.firmanteEmail)||clean(oc.responsableEmail)||clean(oc.firmante);
      if(oc.ocStateV2?!isOcSignerV2(user):(!signer||!sameIdentity(signer,user))) return;
      addUnique(map,workItem({
        key:'oc:'+p.id+':'+oc.id,bucket:'Autorizar',society,projectId:p.id,projectName:p.name,
        title:(p.name||p.id)+' — OC '+(oc.folio||oc.id),cause:oc.ocStateV2?'OC en Firma; puedes firmar como autorizado.':'OC en firma y el dato existente identifica que te toca firmar.',
        source:{type:'oc',ref:oc.id},since:oc.fecha,action:oc.ocStateV2?{view:'firmas',projId:p.id}:pAction(p.id,'docs')
      }));
    });
  });

  const items=[...map.values()].sort((a,b)=>{
    const br=(bucketRank[a.bucket]??99)-(bucketRank[b.bucket]??99); if(br)return br;
    const ad=a.dueDate?daysUntilAt(a.dueDate,now):null,bd=b.dueDate?daysUntilAt(b.dueDate,now):null;
    if(ad!==null||bd!==null){if(ad===null)return 1;if(bd===null)return -1;if(ad!==bd)return ad-bd;}
    return (PRI[a.inboxPriority]??9)-(PRI[b.inboxPriority]??9)||a.key.localeCompare(b.key);
  });
  const buckets=Object.fromEntries(WORK_BUCKETS.map(b=>[b,items.filter(i=>i.bucket===b)]));
  const upcoming=items.filter(i=>{const d=i.dueDate?daysUntilAt(i.dueDate,now):null;return d!==null&&d<=7;});
  return {items,buckets,upcoming,count:items.length};
}

export function filterWorkItemsBySociety(items=[],society='Global') {
  if(!society||society==='Global') return [...items];
  if(society==='Sin clasificar') return (items||[]).filter(i=>i.society===null);
  return (items||[]).filter(i=>i.society===society);
}

export function getUserAttentionCount(attention,user,society='Global') {
  const work=attention?.work;
  if(work?.items) return filterWorkItemsBySociety(work.items,society).length;
  return filterSignalsBySociety(attention?.signals||[],society).filter(s=>signalBelongsToPerson(s,user)||s.kind==='decision').length;
}

function uniqueSignals(list){
  const m=new Map();
  (list||[]).forEach(s=>{if(s?.id&&!m.has(s.id))m.set(s.id,s);});
  return [...m.values()];
}

export function buildAttention2027({projects=[],companies=[],inboxItems=[],profiles=[],user,now=new Date(),thresholds=ATTENTION_THRESHOLDS}={}) {
  const dates=selectDateSignals(projects,now),docs=selectDocumentHealthSignals(projects),companyDocs=selectCompanyDocSignals(companies,now);
  const decisions=selectUserDecisions(inboxItems,user,projects),authorizations=selectWaitingAuthorizations(projects,inboxItems,user);
  const explicitStalled=selectStalledSignals(projects,inboxItems,now);
  const stalled=uniqueSignals([...explicitStalled,...docs.filter(s=>s.source?.severity==='CRITICO')]);
  const finance=selectFinanceSignals(projects,user);
  const signals=uniqueSignals([...dates,...docs,...companyDocs,...decisions,...authorizations,...explicitStalled,...finance]);
  const work=buildWorkQueue2027({projects,inboxItems,user,now});
  return {
    signals:sortSignals(signals,now),
    dates:sortSignals(dates,now),docs:sortSignals(docs,now),companyDocs:sortSignals(companyDocs,now),
    decisions:sortSignals(decisions,now),authorizations:sortSignals(authorizations,now),stalled:sortSignals(stalled,now),finance:sortSignals(finance,now),
    work,
    team:user?.role==='admin'?selectTeamLoad(projects,inboxItems,profiles):[],
    thresholds:{...thresholds}
  };
}
