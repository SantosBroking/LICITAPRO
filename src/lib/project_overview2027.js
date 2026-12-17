// LP-2027-DEV-004 — selectores puros de Main Page. No inventan datos.
import { STATUSES } from './constants.js';
import { projectSociety } from './navigation2027.js';
import { computeDocumentHealth } from './document_health.js';
import { getProjectDateAlerts } from './date_alerts.js';
import { estadoOperativoOC,ocEsPendiente } from './oc_estado.js';
import { selectStalledSignals,sameIdentity } from './attention2027.js';
import { isAuthorizationInbox2027 } from './authorization_workflow2027.js';
import { getProjectCommercialState,getProjectEconomicSources } from './contracts2027.js';

export const PROJECT_DATA_UNAVAILABLE='Dato no disponible';
const field=(value,source,extra={})=>({value:value===undefined||value===null||value===''?PROJECT_DATA_UNAVAILABLE:value,source,...extra});
const openInbox=i=>!['cerrado','aprobado','rechazado','revisado'].includes(i?.status);
const num=v=>Number(v)||0;

export function buildProjectOverviewBasic2027(project={}){
  const society=projectSociety(project);
  const status=STATUSES.find(s=>s.id===project.status);
  const history=Array.isArray(project.statusHistory)?project.statusHistory:[];
  const lastStatus=history.length?history[history.length-1]:null;
  const clientParts=[project.dependencia,project.municipio,project.nivelGobierno].filter(Boolean);
  const objectParts=[project.description||project.name,project.numLicitacion,project.tipoProcedimiento].filter(Boolean);
  return {
    society:field(society||'Sin clasificar','projectSociety(project)'),
    client:field(clientParts.length?clientParts.join(' · '):null,'project.dependencia + municipio + nivelGobierno'),
    object:field(objectParts.length?objectParts.join(' · '):null,'project.description || project.name + numLicitacion + tipoProcedimiento'),
    responsible:field(project.responsable,'project.responsable'),
    contractual:{
      status:field(status?.label||project.status,'STATUSES(project.status)'),
      contractDate:field(project.fechaContrato,'project.fechaContrato'),
      lastChange:field(lastStatus?.date||lastStatus?.fecha||lastStatus?.createdAt,'project.statusHistory[last]'),
    },
  };
}

// Extracción literal de Projects.js DEV-003C: mismas condiciones y mismos textos.
export function buildCcPendientes2027(project={},context={}){
  const ccOCs=project.ordenesCompra||[];
  const ocContext=context.ocContext||{projectFirmas:project.firmas||[],inboxItems:context.inboxFirmasOC||[]};
  const ccOCsSinEnviar=ccOCs.filter(oc=>ocEsPendiente(oc,ocContext));
  const ccOCsEnFirma=ccOCs.filter(oc=>estadoOperativoOC(oc,ocContext)==='en_firma');
  const cot=project.cotizacion||{};
  const ccNumPartidas=(cot.partidas||[]).filter(p=>p.activo&&(p.cantidad||0)>0).length;
  const ccNumEquipo=(cot.equipo||[]).filter(e=>e.usar).length;
  const ccNumServicios=(cot.servicios||[]).filter(s=>s.usar).length;
  const ccHayCotizacion=ccNumPartidas>0||ccNumEquipo>0||ccNumServicios>0;
  const out=[];
  if(!project.dependencia) out.push({t:'Sin cliente / dependencia asignada.',nivel:'aviso'});
  if(!project.company) out.push({t:'Sin empresa operadora asignada.',nivel:'aviso'});
  if(!project.responsable) out.push({t:'Sin responsable asignado.',nivel:'aviso'});
  if(!ccHayCotizacion) out.push({t:'Aún no hay partidas, equipo ni servicios capturados en la cotización.',nivel:'aviso'});
  if(ccHayCotizacion&&ccOCs.length===0) out.push({t:'Hay cotización capturada pero todavía no se genera ninguna orden de compra.',nivel:'aviso'});
  if(ccOCsSinEnviar.length>0) out.push({t:ccOCsSinEnviar.length+' orden(es) de compra sin cerrar: envíalas a firma o márcalas en expediente.',nivel:'aviso'});
  if(ccOCsEnFirma.length>0) out.push({t:ccOCsEnFirma.length+' orden(es) de compra esperando firma.',nivel:'info'});
  return out;
}

function activePartidaQty(cot){
  return (cot?.partidas||[]).filter(p=>p?.activo&&num(p.cantidad)>0).reduce((s,p)=>s+num(p.cantidad),0);
}

function offeredSource(project,commercial){
  const candidates=(commercial?.quotes||[]).filter(q=>q.latestVersion?.snapshot?.cot);
  const presented=candidates.find(q=>q.presented);
  const authorized=candidates.find(q=>q.offerState?.state==='autorizada_para_presentacion');
  const chosen=presented||authorized;
  if(chosen){
    return {
      value:activePartidaQty(chosen.latestVersion.snapshot.cot),
      source:(chosen.presented?'versión presentada ':'versión autorizada ')+('V'+chosen.latestVersion.number)+' snapshot.cot.partidas activas',
      asOf:chosen.latestVersion.frozenAt||null,
      contracted:false,
    };
  }
  return {
    value:activePartidaQty(project?.cotizacion),
    source:'project.cotizacion.partidas activas — en cotización, no contratada',
    asOf:project?.updated_at||project?.updatedAt||null,
    contracted:false,
  };
}

function actionForCc(text){
  if(text.includes('cliente')||text.includes('empresa operadora')||text.includes('responsable'))return 'general';
  if(text.includes('cotización'))return 'comercial';
  if(text.includes('orden(es) de compra')||text.includes('orden de compra'))return 'abastecimiento';
  return 'general';
}

export function buildProjectOverview2027(project={},deps={},user,options={}){
  const now=options.now||new Date();
  const vehicles=(deps.vehicles||[]).filter(v=>(v.projectId||v.project_id)===project.id);
  const inboxItems=deps.inboxItems||[];
  const commercial=getProjectCommercialState(project,{...deps,user,inboxItems});
  const offered=offeredSource(project,commercial);
  const assigned=vehicles.length;
  const deliveredByStatus=vehicles.filter(v=>['Entregada','Cobrada'].includes(v.statusEntrega)).length;
  const withActa=vehicles.filter(v=>v.actaEntrega?.fechaEntrega).length;
  const deliveredWithoutActa=vehicles.filter(v=>['Entregada','Cobrada'].includes(v.statusEntrega)&&!v.actaEntrega?.fechaEntrega).length;
  const actaWithoutDelivered=vehicles.filter(v=>v.actaEntrega?.fechaEntrega&&!['Entregada','Cobrada'].includes(v.statusEntrega)).length;
  const byStatus={};
  for(const v of vehicles) byStatus[v.statusEntrega||'Sin statusEntrega']=(byStatus[v.statusEntrega||'Sin statusEntrega']||0)+1;

  const ocContext={projectFirmas:project.firmas||[],inboxItems};
  const cc=buildCcPendientes2027(project,{ocContext});
  const stalled=selectStalledSignals([project],inboxItems,now).map(s=>({
    text:s.title,
    cause:s.cause,
    responsible:s.person||project.responsable||'Sin asignar',
    action:s.action?.projTab==='docs'?'expediente':'general',
    source:'attention2027.selectStalledSignals',
  }));
  const whatMissing=[
    ...cc.map(x=>({text:x.t,cause:x.t,responsible:project.responsable||'Sin asignar',action:actionForCc(x.t),source:'Projects.ccPendientes'})),
    ...stalled,
  ];

  const commitments=[
    ...getProjectDateAlerts(project,{now}).map(a=>({
      label:a.label,date:a.date,detail:a.days<0?'Vencido':'En '+a.days+' día(s)',action:'general',
      source:'date_alerts.getProjectDateAlerts',
    })),
    ...(project.ordenesCompra||[]).filter(oc=>estadoOperativoOC(oc,ocContext)==='en_firma').map(oc=>({
      label:'OC '+(oc.folio||oc.id),date:oc.fecha||null,detail:'Esperando firma',action:'abastecimiento',
      source:'oc_estado.estadoOperativoOC',
    })),
  ];

  const health=project.documentHealth||computeDocumentHealth(project);
  const assignedInbox=inboxItems.filter(i=>i.project_id===project.id&&openInbox(i)&&sameIdentity(i.assigned_to,user)&&!(user?.role!=='admin'&&isAuthorizationInbox2027(i)));
  const df001=user?.role==='admin'?{
    participation:commercial.participation,
    pending:commercial.pendingAuthorizations.map(i=>({
      id:i.id,type:i.type,assignedTo:i.assigned_to,status:i.status,
      versionNumber:i.data?.versionNumber??null,quoteUid:i.data?.quoteUid??null,
    })),
    quotes:commercial.quotes.map(q=>({
      quoteUid:q.quoteUid,folio:q.folio,latestVersion:q.latestVersion?.number??null,
      offerState:q.offerState?.state||'no_solicitada',presented:!!q.presented,
    })),
  }:null;

  const economy=getProjectEconomicSources(project,{...deps,user,inboxItems,vehicles},user);
  const progress=offered.value>0?{
    value:withActa+' de '+offered.value+' con acta de entrega',
    numerator:withActa,denominator:offered.value,
    source:'actaEntrega.fechaEntrega / '+offered.source,
  }:field(null,'Sin denominador ofertado confiable');

  return {
    basic:buildProjectOverviewBasic2027(project),
    whatMissing,
    quantities:{
      offered:field(offered.value,'Ofertadas: '+offered.source,{asOf:offered.asOf,note:'No existe cantidad contratada: brecha'}),
      received:field(null,'No existe registro de recepción',{note:'Dato no disponible: no existe registro de recepción'}),
      assigned:field(assigned,'vehicles del proyecto (con y sin VIN)'),
      deliveredByStatus:field(deliveredByStatus,"statusEntrega ∈ {'Entregada','Cobrada'}"),
      withDeliveryAct:field(withActa,'actaEntrega.fechaEntrega'),
      byStatus,
      discrepancies:{
        deliveredWithoutActa,
        actaWithoutDelivered,
        messages:[
          ...(deliveredWithoutActa?[deliveredWithoutActa+' marcado(s) como entregados/cobrados sin acta']:[]),
          ...(actaWithoutDelivered?[actaWithoutDelivered+' con acta sin statusEntrega Entregada/Cobrada']:[]),
        ],
      },
    },
    operationalProgress:progress,
    commitments,
    documentHealth:{
      total:health.total,completos:health.completos,resumen:health.resumen,
      critical:(health.pendientes||[]).filter(x=>x.severidad==='CRITICO'),
      pending:(health.pendientes||[]).filter(x=>x.severidad==='PENDIENTE'),
      source:'computeDocumentHealth(project)',
    },
    authorizations:{assignedInbox:assignedInbox.map(i=>({id:i.id,title:i.title,type:i.type,status:i.status,assignedTo:i.assigned_to})),df001},
    economy,
  };
}
