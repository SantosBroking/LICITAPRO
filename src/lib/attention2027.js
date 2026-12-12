// LP-2027-DEV-002 — capa pura de lectura derivada. Nunca escribe.
import { FINAL_STATUS, STATUSES } from './constants.js';
import { computeDocumentHealth } from './document_health.js';
import { getProjectDateAlerts, daysUntilAt } from './date_alerts.js';
import { estadoOperativoOC } from './oc_estado.js';
import { projectSociety } from './navigation2027.js';
import { ATTENTION_THRESHOLDS } from './attention_thresholds.js';

const APPROVAL_TYPES=new Set(['aprobar_precio','aprobar_factura_proveedor','cotizacion_revision','revisar_documento','duda_admin']);
const APPROVAL_ACTIONS=new Set(['aprobar','revisar','confirmar']);
const CLOSED_INBOX=new Set(['cerrado','aprobado','rechazado']);
const SEV={critical:0,high:1,medium:2,low:3};
const PRI={urgente:0,alta:1,media:2,baja:3};
const STATUS_RANK=Object.fromEntries(STATUSES.map((s,i)=>[s.id,i]));
const DAY=86400000;
const clean=v=>typeof v==='string'?v.trim():'';
const lower=v=>clean(v).toLowerCase();
const time=v=>{
  if(!v) return null;
  const normalized=typeof v==='string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(v)?v.replace(' ','T'):v;
  const t=new Date(normalized).getTime();
  return Number.isFinite(t)?t:null;
};
const ageDays=(v,now)=>{const a=time(v),b=time(now);return a===null||b===null?null:Math.floor((b-a)/DAY);};
const isPast=(v,now)=>{const a=time(v),b=time(now);return a!==null&&b!==null&&a<b;};
const open=i=>!CLOSED_INBOX.has(i?.status);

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
    id:x.id, kind:x.kind, society:x.society??null,
    ...(x.projectId?{projectId:x.projectId}:{}),
    title:x.title||'Asunto', cause:x.cause||'Dato de origen disponible.',
    source:x.source,
    ...(x.person?{person:x.person}:{}),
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

export function selectDateSignals(projects=[],now=new Date()) {
  return (projects||[]).filter(p=>!FINAL_STATUS.includes(p.status)).flatMap(p =>
    getProjectDateAlerts(p,{now}).map(a=>signal({
      id:'A1:'+p.id+':'+a.label+':'+a.date,kind:'date_alert',society:projectSociety(p),projectId:p.id,
      title:(p.name||p.id)+' — '+a.label,
      cause:a.days<0?a.label+' venció el '+a.date+' ('+(-a.days)+' día(s) atrás).':
        a.days===0?a.label+' vence hoy ('+a.date+').':a.label+' vence en '+a.days+' día(s), el '+a.date+'.',
      source:{type:'project_date',ref:a.label+'|'+a.date},person:p.responsable||undefined,dueDate:a.date,
      severity:a.level==='r'?'critical':'medium',action:pAction(p.id)
    }))
  );
}

export function selectDocumentHealthSignals(projects=[]) {
  const out=[];
  (projects||[]).filter(p=>!FINAL_STATUS.includes(p.status)).forEach(p=>{
    const h=p.documentHealth||computeDocumentHealth(p);
    (h?.pendientes||[]).filter(i=>i.severidad==='CRITICO'||i.severidad==='PENDIENTE').forEach(i=>out.push(signal({
      id:'A2:'+p.id+':'+i.key,kind:'doc_health',society:projectSociety(p),projectId:p.id,
      title:(p.name||p.id)+' — '+i.label,cause:'Salud documental reporta '+i.severidad+': falta '+i.label+'.',
      source:{type:'doc_health',ref:i.key},person:p.responsable||undefined,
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
      severity:days<0?'critical':days<=7?'high':'medium',action:{view:'companies'}
    }));
  }));
  return out;
}

export function selectUserDecisions(inboxItems=[],user,projects=[]) {
  if(!user) return [];
  return (inboxItems||[]).filter(i=>{
    if(!open(i)||!isApprovalInbox(i)) return false;
    const assigned=clean(i.assigned_to);
    return assigned?sameIdentity(assigned,user):user.role==='admin';
  }).map(i=>{
    const p=(projects||[]).find(x=>x.id===i.project_id);
    return signal({
    id:'D1:'+i.id,kind:'decision',society:p?projectSociety(p):null,projectId:i.project_id||undefined,
    title:i.title||i.data?.proyectoNombre||'Decisión pendiente',
    cause:'Inbox abierto solicita '+(clean(i.data?.accionSolicitada)||i.type)+'; estatus '+i.status+'.',
    source:{type:'inbox',ref:i.id},person:i.assigned_to||user.email||user.name,
    severity:i.data?.prioridad==='urgente'?'critical':'high',roleScope:user.role==='admin'?'admin':'self',
    inboxPriority:i.data?.prioridad,action:{view:'inbox',inboxId:i.id}
  });});
}

const waitingInbox=i=>clean(i.assigned_to)||clean(i.data?.firmanteEmail)||(isApprovalInbox(i)?'Administración':'No identificado');

export function selectWaitingAuthorizations(projects=[],inboxItems=[],user) {
  if(user?.role!=='admin') return [];
  const out=[];
  (inboxItems||[]).forEach(i=>{
    const firma=i.type==='firma_documento'&&!['cerrado','rechazado'].includes(i.status)&&['pendiente_firma','firmado'].includes(i.data?.firmaStatus);
    const approval=open(i)&&isApprovalInbox(i);
    if(!firma&&!approval) return;
    const p=(projects||[]).find(x=>x.id===i.project_id);
    out.push(signal({
      id:'D2:inbox:'+i.id,kind:'authorization',society:p?projectSociety(p):null,projectId:i.project_id||undefined,
      title:i.title||i.data?.proyectoNombre||'Autorización pendiente',
      cause:firma?'Firma de Inbox en estado '+i.data.firmaStatus+'; falta cierre del flujo.':'Inbox de aprobación continúa en estado '+i.status+'.',
      source:{type:'inbox',ref:i.id},waitingOn:waitingInbox(i),severity:'high',roleScope:'admin',
      inboxPriority:i.data?.prioridad,action:{view:'inbox',inboxId:i.id}
    }));
  });
  (projects||[]).forEach(p=>{
    (p.firmas||[]).filter(f=>['en_aprobacion','en_firma','en_visto'].includes(f.estatus)).forEach(f=>{
      const who=clean(f.responsable?.email)||clean(f.responsable?.nombre)||clean(f.responsableNombre)||'No identificado';
      out.push(signal({
        id:'D2:firma:'+p.id+':'+f.id,kind:'authorization',society:projectSociety(p),projectId:p.id,
        title:(p.name||p.id)+' — '+(f.titulo||'Firma'),cause:'Firma antigua continúa en estado '+f.estatus+'.',
        source:{type:'firma',ref:f.id},person:who,waitingOn:who,severity:'high',roleScope:'admin',
        action:{view:'firmas',projId:p.id}
      }));
    });
    const ctx={projectFirmas:p.firmas||[],inboxItems:(inboxItems||[]).filter(i=>i.project_id===p.id)};
    (p.ordenesCompra||[]).forEach(oc=>{
      if(estadoOperativoOC(oc,ctx)!=='en_firma') return;
      const item=ctx.inboxItems.find(i=>i.data?.ocId===oc.id||(!i.data?.ocId&&i.data?.documentoFolio===oc.folio));
      const who=item?waitingInbox(item):'No identificado';
      out.push(signal({
        id:'D2:oc:'+p.id+':'+oc.id,kind:'authorization',society:projectSociety(p),projectId:p.id,
        title:(p.name||p.id)+' — OC '+(oc.folio||oc.id),cause:'Orden de compra en estado operativo en_firma.',
        source:{type:'oc',ref:oc.id},waitingOn:who,severity:'high',roleScope:'admin',action:pAction(p.id,'docs')
      }));
    });
  });
  return out;
}

export function selectStalledSignals(projects=[],inboxItems=[],now=new Date(),thresholds=ATTENTION_THRESHOLDS) {
  const out=[],X=thresholds.stalledFlowDays,N=thresholds.staleActivityDays;
  (inboxItems||[]).forEach(i=>{
    if(i.status!=='cambios_solicitados') return;
    const age=ageDays(i.updated_at||i.created_at,now);
    if(age===null||age<=X) return;
    const p=(projects||[]).find(x=>x.id===i.project_id);
    out.push(signal({
      id:'S1:'+i.id,kind:'stalled',society:p?projectSociety(p):null,projectId:i.project_id||undefined,title:i.title||i.data?.proyectoNombre||'Inbox detenido',
      cause:'Inbox en cambios_solicitados sin movimiento por '+age+' día(s) (> '+X+').',source:{type:'inbox',ref:i.id},
      person:i.assigned_to||i.created_by||undefined,severity:'critical',inboxPriority:i.data?.prioridad,action:{view:'inbox',inboxId:i.id}
    }));
  });
  (projects||[]).filter(p=>!FINAL_STATUS.includes(p.status)).forEach(p=>{
    (p.firmas||[]).forEach(f=>{
      const age=ageDays(f.fechaCreacion,now);
      const stalled=f.estatus==='rechazado'||(['en_firma','en_visto'].includes(f.estatus)&&age!==null&&age>X);
      if(!stalled) return;
      const who=clean(f.responsable?.email)||clean(f.responsable?.nombre)||clean(f.responsableNombre)||undefined;
      out.push(signal({
        id:'S2:'+p.id+':'+f.id,kind:'stalled',society:projectSociety(p),projectId:p.id,title:(p.name||p.id)+' — '+(f.titulo||'Firma detenida'),
        cause:f.estatus==='rechazado'?'Firma antigua rechazada; requiere corrección.':'Firma antigua en '+f.estatus+' por '+age+' día(s) (> '+X+').',
        source:{type:'firma',ref:f.id},person:who,severity:'critical',action:{view:'firmas',projId:p.id}
      }));
    });
    [
      ['fechaAclaraciones','aclaraciones','Aclaraciones'],
      ['fechaPropuesta','presentada','Propuesta'],
      ['fechaFallo','ganada','Fallo'],
      ['fechaContrato','contrato','Contrato']
    ].forEach(([field,expected,label])=>{
      const date=p[field];
      if(!date||!isPast(date,now)) return;
      const actual=STATUS_RANK[p.status],need=STATUS_RANK[expected];
      if(actual===undefined||need===undefined||actual>=need) return;
      out.push(signal({
        id:'S3:'+p.id+':'+field,kind:'stalled',society:projectSociety(p),projectId:p.id,title:(p.name||p.id)+' — '+label+' sin avance',
        cause:label+' ya pasó ('+date+') y el estatus sigue en '+p.status+', anterior a '+expected+'.',
        source:{type:'project_status',ref:field+'|'+p.status},person:p.responsable||undefined,dueDate:date,severity:'critical',action:pAction(p.id)
      }));
    });
    const acts=(p.activity||[]).map(a=>a?.date).filter(Boolean).map(v=>({v,t:time(v)})).filter(x=>x.t!==null).sort((a,b)=>b.t-a.t);
    if(acts.length){
      const age=ageDays(acts[0].v,now);
      if(age!==null&&age>N) out.push(signal({
        id:'S4:'+p.id,kind:'stalled',society:projectSociety(p),projectId:p.id,title:(p.name||p.id)+' — sin actividad reciente',
        cause:'Último movimiento registrado hace '+age+' día(s) (> '+N+').',source:{type:'project_status',ref:'activity'},
        person:p.responsable||undefined,severity:'high',action:pAction(p.id)
      }));
    }
    const ctx={projectFirmas:p.firmas||[],inboxItems:(inboxItems||[]).filter(i=>i.project_id===p.id)};
    (p.ordenesCompra||[]).forEach(oc=>{
      if(estadoOperativoOC(oc,ctx)!=='en_firma') return;
      const age=ageDays(oc.fecha,now);
      if(age===null||age<=X) return;
      out.push(signal({
        id:'S5:'+p.id+':'+oc.id,kind:'stalled',society:projectSociety(p),projectId:p.id,title:(p.name||p.id)+' — OC '+(oc.folio||oc.id)+' detenida',
        cause:'OC en firma por '+age+' día(s) (> '+X+'), según fecha '+oc.fecha+'.',source:{type:'oc',ref:oc.id},
        severity:'critical',action:pAction(p.id,'docs')
      }));
    });
  });
  return out;
}

export function selectFinanceSignals(projects=[],user) {
  if(user?.role!=='admin') return [];
  return (projects||[]).filter(p=>p.status==='facturado').map(p=>signal({
    id:'F:'+p.id,kind:'finance_followup',society:projectSociety(p),projectId:p.id,
    title:(p.name||p.id)+' — seguimiento de cobro',cause:'Estatus actual: facturado; aún no está cobrado.',
    source:{type:'project_status',ref:'status|facturado'},person:p.responsable||undefined,severity:'medium',roleScope:'admin',action:pAction(p.id)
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
    return (PRI[a.inboxPriority]??9)-(PRI[b.inboxPriority]??9);
  });
}
export function filterSignalsBySociety(signals=[],society='Global') {
  if(!society||society==='Global') return [...signals];
  return (signals||[]).filter(s=>s.society===society);
}
export function signalBelongsToPerson(s,person){return sameIdentity(s?.person,person);}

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
    ensure(resolve(p.responsable)).projects++;
    (p.firmas||[]).filter(f=>f.estatus!=='completado').forEach(f=>{
      const v=clean(f.responsable?.email)||clean(f.responsable?.nombre)||clean(f.responsableNombre);
      ensure(resolve(v)).signatures++;
    });
  });
  (inboxItems||[]).forEach(i=>{
    if(i.assigned_to) ensure(resolve(i.assigned_to)).inboxAssigned++;
    if(i.created_by&&open(i)) ensure(resolve(i.created_by)).createdWaiting++;
  });
  const out=[...rows.values()];
  out.forEach(r=>{r.total=r.projects+r.inboxAssigned+r.createdWaiting+r.signatures;});
  return out.sort((a,b)=>b.total-a.total||a.person.localeCompare(b.person));
}

export function buildAttention2027({projects=[],companies=[],inboxItems=[],profiles=[],user,now=new Date(),thresholds=ATTENTION_THRESHOLDS}={}) {
  const dates=selectDateSignals(projects,now),docs=selectDocumentHealthSignals(projects),companyDocs=selectCompanyDocSignals(companies,now);
  const decisions=selectUserDecisions(inboxItems,user,projects),authorizations=selectWaitingAuthorizations(projects,inboxItems,user);
  const stalled=selectStalledSignals(projects,inboxItems,now,thresholds),finance=selectFinanceSignals(projects,user);
  return {
    signals:sortSignals([...dates,...docs,...companyDocs,...decisions,...authorizations,...stalled,...finance],now),
    dates:sortSignals(dates,now),docs:sortSignals(docs,now),companyDocs:sortSignals(companyDocs,now),
    decisions:sortSignals(decisions,now),authorizations:sortSignals(authorizations,now),stalled:sortSignals(stalled,now),finance:sortSignals(finance,now),
    team:user?.role==='admin'?selectTeamLoad(projects,inboxItems,profiles):[],
    thresholds:{...thresholds}
  };
}
