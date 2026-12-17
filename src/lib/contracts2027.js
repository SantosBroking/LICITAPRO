// LP-2027-PKG-01 Paso 0 — frontera pura entre DEV-003D y DEV-004.
import { calcCotizacion } from './calc.js';
import { getPermissions } from './permissions.js';
import { quoteStore2027 } from './quote_store2027.js';
import { quoteVersions2027 } from './quote_versions2027.js';
import { projectSociety } from './navigation2027.js';
import {
  participationAuthorizationState2027,
  offerAuthorizationState2027,
  isCurrentAuthorizationItem2027,
  presentationRecorded2027,
} from './authorization_workflow2027.js';

const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const num=v=>Number(v)||0;
const asOfProject=p=>p?.updated_at||p?.updatedAt||null;
const sourced=(value,source,asOf)=>({value,source,asOf:asOf||null});

/**
 * Contrato comercial compartido. No accede a almacenamiento por cuenta propia:
 * todos los repositorios/datos entran por deps.
 *
 * @param {object} project
 * @param {object} deps
 * @returns {{participation:string,quotes:Array,selectedOffer:null,pendingAuthorizations:Array}}
 */
export function getProjectCommercialState(project,deps={}){
  const inboxItems=deps.inboxItems||[];
  const user=deps.user||null;
  const quoteStore=deps.quoteStore||quoteStore2027;
  const quoteVersions=deps.quoteVersions||quoteVersions2027;
  const byUid=new Map();

  const add=({cot,sociedad,linked=true,source='project'})=>{
    const quoteUid=cot?.quoteUid;
    if(!quoteUid)return;
    const current=byUid.get(quoteUid)||{quoteUid,folio:cot?.folio||'',sociedad:sociedad||'',linked,source,cot};
    if(!current.folio&&cot?.folio)current.folio=cot.folio;
    if(!current.sociedad&&sociedad)current.sociedad=sociedad;
    current.linked=current.linked||linked;
    byUid.set(quoteUid,current);
  };

  add({cot:project?.cotizacion,sociedad:projectSociety(project),linked:true,source:'project'});

  if(quoteStore&&user){
    const listed=quoteStore.list(user);
    for(const row of listed?.data||[]){
      if(row?.linkedProjectId===project?.id){
        add({cot:row.cotizacion,sociedad:row.sociedad||projectSociety(project),linked:true,source:'standalone'});
      }
    }
  }

  const quotes=[...byUid.values()].map(q=>{
    const versions=quoteVersions&&user?(quoteVersions.list(user,q.quoteUid)?.data||[]):[];
    const latestVersion=versions.length?[...versions].sort((a,b)=>num(a.number)-num(b.number)).at(-1):null;
    const offerState=latestVersion
      ? offerAuthorizationState2027(q.quoteUid,latestVersion.number,inboxItems)
      : {state:'no_solicitada',cycle:null,approved:[],missing:[]};
    const presented=latestVersion
      ? presentationRecorded2027(project,q.quoteUid,latestVersion.number,latestVersion.integrity)
      : false;
    return {
      quoteUid:q.quoteUid,
      folio:q.folio||'',
      sociedad:q.sociedad||'',
      linked:!!q.linked,
      latestVersion:latestVersion?clone(latestVersion):null,
      offerState:clone(offerState),
      presented,
    };
  });

  return {
    participation:participationAuthorizationState2027(project?.id,inboxItems).state,
    quotes,
    selectedOffer:null,
    pendingAuthorizations:clone(inboxItems.filter(i=>i?.project_id===project?.id&&isCurrentAuthorizationItem2027(i,inboxItems))),
  };
}

function billingSources(project,vehicles=[]){
  const rows=(vehicles||[]).filter(v=>(v.projectId||v.project_id)===project?.id);
  const spec=[
    ['agencia','facturaAgencia'],
    ['intermedia','facturaIntermedia'],
    ['gobierno','facturaGobierno'],
  ];
  const out={};
  for(const [key,field] of spec){
    let count=0,total=0,paid=0,latest=null;
    for(const v of rows){
      const f=v?.[field];
      if(!f?.folio)continue;
      count++; total+=num(f.total);
      if(['Pagada','Cobrada'].includes(f.statusPago))paid++;
      const stamp=f.fecha||v.updated_at||v.updatedAt||null;
      if(stamp&&(!latest||String(stamp)>String(latest)))latest=stamp;
    }
    out[key]={
      count:sourced(count,'Vehicles.BillingTab:'+field+'.folio',latest),
      total:sourced(total,'Vehicles.BillingTab:'+field+'.total',latest),
      paid:sourced(paid,'Vehicles.BillingTab:'+field+'.statusPago',latest),
    };
  }
  return out;
}

function frozenEconomicCandidate(project,deps={}){
  const state=getProjectCommercialState(project,deps);
  let best=null;
  for(const q of state.quotes){
    const versions=q.latestVersion?[q.latestVersion]:[];
    for(const v of versions){
      const presented=presentationRecorded2027(project,q.quoteUid,v.number,v.integrity);
      const offer=offerAuthorizationState2027(q.quoteUid,v.number,deps.inboxItems||[]);
      const rank=presented?2:(offer.state==='autorizada_para_presentacion'?1:0);
      if(rank&&(!best||rank>best.rank||num(v.number)>num(best.version.number)))best={rank,version:v,quoteUid:q.quoteUid,presented};
    }
  }
  return best;
}

/**
 * Devuelve exclusivamente fuentes económicas existentes. Empleados reciben null.
 * Flujo permanece excluido: pendiente F08 / DF-004.
 */
export function getProjectEconomicSources(project,deps={},user){
  if(!getPermissions(user).isAdmin)return null;
  const currentCot=project?.cotizacion||{};
  const currentCalc=calcCotizacion(currentCot);
  const currentAsOf=asOfProject(project);
  const fields=['ventaTotal','ventaSIVA','ivaVenta','costoTotalCIVA','utilBruta','utilNeta','margen','margenNeto','unidades'];
  const currentQuote={};
  for(const k of fields)currentQuote[k]=sourced(currentCalc?.[k]??0,'calcCotizacion(project.cotizacion).'+k,currentAsOf);

  const candidate=frozenEconomicCandidate(project,{...deps,user});
  let frozenOffer=null;
  if(candidate?.version?.snapshot?.calc){
    frozenOffer={quoteUid:candidate.quoteUid,versionNumber:candidate.version.number,presented:!!candidate.presented,values:{}};
    for(const k of fields)frozenOffer.values[k]=sourced(candidate.version.snapshot.calc?.[k]??0,'quote_version.snapshot.calc.'+k,candidate.version.frozenAt);
  }

  const purchaseOrdersTotal=(project?.ordenesCompra||[]).reduce(
    (sum,oc)=>sum+(oc.partidas||[]).reduce((s,p)=>s+num(p.precioUnit)*num(p.cantidad),0),0
  );

  return {
    currentQuote,
    frozenOffer,
    purchaseOrdersTotal:sourced(purchaseOrdersTotal,'Projects.ccTotalOCs: ordenesCompra[].partidas precioUnit*cantidad',currentAsOf),
    billing:billingSources(project,deps.vehicles||[]),
    flow:{value:null,source:'pendiente F08 / DF-004',asOf:null},
  };
}


export const REPOSITORY_CONTRACTS_2027=Object.freeze({
  quoteStore:Object.freeze(['list','get','create','update','linkToProject']),
  quoteVersions:Object.freeze(['list','get','freeze','draftFrom']),
  authorization:Object.freeze(['action']),
});
export function repositoryContractShape2027(repo,kind){
  const expected=REPOSITORY_CONTRACTS_2027[kind]||[];
  return expected.map(name=>({name,implemented:typeof repo?.[name]==='function'}));
}
export function repositoryContractOk2027(repo,kind){
  return repositoryContractShape2027(repo,kind).every(x=>x.implemented);
}
