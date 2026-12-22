// LP-2027-DEV-003C — estados derivados DF-001 sobre Inbox; nunca escribe versiones.
import { PREVIEW_AUTHORIZERS_2027, SINGLE_APPROVAL_POLICY_V2, DEMO_APPROVER_EMAIL_V2 } from './authorizers2027.js';

export const AUTHORIZATION_INBOX_TYPES_2027=Object.freeze([
  'autorizar_participacion','validar_oferta_financiera','aprobar_oferta'
]);
const TYPE_SET=new Set(AUTHORIZATION_INBOX_TYPES_2027);
const PENDING=new Set(['pendiente','en_revision']);
const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
const when=i=>String(i?.data?.authorizationCycleStartedAt||i?.created_at||'');

export function isAuthorizationInbox2027(item){ return !!item&&TYPE_SET.has(item.type); }

export function authorizationRuleForProject2027(project){
  return project?.tipoOperacion==='Licitación pública'
    ? {applies:true,rule:'DF-001'}
    : {applies:false,rule:null,message:'Sin regla de autorización aprobada para este tipo de operación.'};
}

export function participationAuthorizationState2027(projectId,inboxItems=[]){
  const rows=(inboxItems||[]).filter(i=>i.type==='autorizar_participacion'&&i.project_id===projectId).sort((a,b)=>when(a).localeCompare(when(b)));
  const item=rows[rows.length-1]||null;
  if(!item) return {state:'no_solicitada',item:null};
  if(item.status==='aprobado') return {state:'autorizada',item};
  if(item.status==='cambios_solicitados') return {state:'devuelta',item};
  if(item.status==='rechazado') return {state:'rechazada',item};
  return {state:'pendiente',item};
}

function offerRows(inboxItems,quoteUid){
  return (inboxItems||[]).filter(i=>
    (i.type==='validar_oferta_financiera'||i.type==='aprobar_oferta')&&i.data?.quoteUid===quoteUid
  );
}
export function offerAuthorizationCycles2027(quoteUid,inboxItems=[]){
  const groups=new Map();
  for(const item of offerRows(inboxItems,quoteUid)){
    const key=item.data?.authorizationCycleId||('legacy:'+item.data?.versionNumber+':'+item.data?.versionIntegrity);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(item);
  }
  return [...groups.entries()].map(([id,items])=>{
    const first=[...items].sort((a,b)=>when(a).localeCompare(when(b)))[0];
    return {
      id,items,startedAt:first?.data?.authorizationCycleStartedAt||first?.created_at||'',
      versionNumber:Number(first?.data?.versionNumber||0),
      versionIntegrity:first?.data?.versionIntegrity||''
    };
  }).sort((a,b)=>String(a.startedAt).localeCompare(String(b.startedAt)));
}

function decisionEntry(item){
  const hist=Array.isArray(item?.history)?item.history:[];
  return [...hist].reverse().find(h=>['aprobado','rechazado','cambios_solicitados'].includes(h?.accion))||null;
}

export function offerAuthorizationState2027(quoteUid,versionNumber,inboxItems=[]){
  const cycles=offerAuthorizationCycles2027(quoteUid,inboxItems);
  const matching=cycles.filter(c=>c.versionNumber===Number(versionNumber));
  const cycle=matching[matching.length-1]||null;
  if(!cycle) return {state:'no_solicitada',cycle:null,approved:[],missing:['Santiago']};
  const terminal=cycle.items.find(i=>i.status==='rechazado'||i.status==='cambios_solicitados');
  if(terminal) return {
    state:terminal.status==='rechazado'?'rechazada':'devuelta',
    cycle,terminalItem:terminal,decision:decisionEntry(terminal),approved:[],missing:[]
  };

  const latest=cycles[cycles.length-1]||cycle;
  if(latest.id!==cycle.id) return {state:'sustituida',cycle,substitutedBy:latest.versionNumber,approved:[],missing:[]};

  const integrity=cycle.versionIntegrity;
  const sameIntegrity=i=>i.data?.versionIntegrity===integrity;
  if(cycle.items.some(i=>i.data?.approvalPolicy===SINGLE_APPROVAL_POLICY_V2)){
    const only=cycle.items.find(i=>i.type==='aprobar_oferta'&&i.data?.approvalPolicy===SINGLE_APPROVAL_POLICY_V2&&sameIntegrity(i)&&norm(i.assigned_to)===DEMO_APPROVER_EMAIL_V2);
    const approved=only?.status==='aprobado'&&decisionEntry(only)?.por===DEMO_APPROVER_EMAIL_V2;
    return {state:approved?'autorizada_para_presentacion':'en_aprobacion',cycle,approved:approved?['Santiago']:[],missing:approved?[]:['Santiago']};
  }
  // Los ciclos históricos conservan sus decisiones y su regla anterior; no se reescriben.
  const mau=cycle.items.find(i=>i.type==='validar_oferta_financiera'&&sameIntegrity(i));
  if(!mau||mau.status!=='aprobado') return {state:'en_validacion_financiera',cycle,approved:[],missing:['Mau']};

  const approvalItems=cycle.items.filter(i=>i.type==='aprobar_oferta'&&sameIntegrity(i));
  const santiago=approvalItems.find(i=>norm(i.assigned_to)===norm(PREVIEW_AUTHORIZERS_2027.aprobacion_oferta[0]));
  const thiago=approvalItems.find(i=>norm(i.assigned_to)===norm(PREVIEW_AUTHORIZERS_2027.aprobacion_oferta[1]));
  const approved=['Mau'];
  const missing=[];
  if(santiago?.status==='aprobado') approved.push('Santiago'); else missing.push('Santiago');
  if(thiago?.status==='aprobado') approved.push('Thiago'); else missing.push('Thiago');
  if(!missing.length) return {state:'autorizada_para_presentacion',cycle,approved,missing:[]};
  return {state:'en_aprobacion',cycle,approved,missing};
}

export function authorizationLine2027({projectId,quoteUid,versionNumber,inboxItems=[]}={}){
  const participation=participationAuthorizationState2027(projectId,inboxItems);
  const offer=quoteUid?offerAuthorizationState2027(quoteUid,versionNumber,inboxItems):{state:'no_solicitada',cycle:null};
  const findDecision=(type,email)=>{
    const rows=(offer.cycle?.items||[]).filter(i=>i.type===type&&(!email||norm(i.assigned_to)===norm(email)));
    const item=rows[rows.length-1]||null;
    return item?{status:item.status,assigned_to:item.assigned_to,decision:decisionEntry(item)}:null;
  };
  return {
    participation:{state:participation.state,item:participation.item},
    mau:findDecision('validar_oferta_financiera'),
    santiago:findDecision('aprobar_oferta',PREVIEW_AUTHORIZERS_2027.aprobacion_oferta[0]),
    thiago:findDecision('aprobar_oferta',PREVIEW_AUTHORIZERS_2027.aprobacion_oferta[1]),
    offer
  };
}

export function authorizationBlockingReason2027({projectId,quoteUid,versionNumber,inboxItems=[]}={}){
  const p=participationAuthorizationState2027(projectId,inboxItems);
  if(p.state!=='autorizada') return p.state==='no_solicitada'?'Participación no autorizada':'Participación: '+p.state;
  if(!quoteUid) return 'Falta versión congelada';
  const o=offerAuthorizationState2027(quoteUid,versionNumber,inboxItems);
  if(o.state==='en_validacion_financiera') return 'Falta validación financiera de Mau';
  if(o.state==='en_aprobacion') return 'Falta aprobación de '+o.missing.join(' y ');
  if(o.state==='sustituida') return 'Versión sustituida por V'+o.substitutedBy;
  if(o.state==='devuelta') return 'Versión devuelta para corrección';
  if(o.state==='rechazada') return 'Versión rechazada';
  if(o.state==='autorizada_para_presentacion') return '';
  return 'Autorizaciones no solicitadas';
}

export function isCurrentAuthorizationItem2027(item,inboxItems=[]){
  if(!isAuthorizationInbox2027(item)||!PENDING.has(item.status)) return false;
  if(item.type==='autorizar_participacion'){
    return participationAuthorizationState2027(item.project_id,inboxItems).item?.id===item.id;
  }
  const state=offerAuthorizationState2027(item.data?.quoteUid,item.data?.versionNumber,inboxItems);
  return state.cycle?.id===item.data?.authorizationCycleId && !['sustituida','devuelta','rechazada','autorizada_para_presentacion'].includes(state.state);
}

export function presentationRecorded2027(project,quoteUid,versionNumber,versionIntegrity){
  return (project?.activity||[]).some(a=>
    a?.tipo==='oferta_presentada'&&a.quoteUid===quoteUid&&Number(a.versionNumber)===Number(versionNumber)&&a.versionIntegrity===versionIntegrity
  );
}
