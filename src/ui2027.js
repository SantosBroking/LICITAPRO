// LP-2027-DEV-002 iteración 2 — Inicio y Mi trabajo consumen la misma capa attention2027.
import { h, useState } from './lib/core.js';
import { ProjectsList } from './views/Projects.js';
import Dashboard from './views/Dashboard.js';
import { Inbox } from './views/Inbox.js';
import FirmasView from './views/Firmas.js';
import { STATUSES } from './lib/constants.js';
import { projectSociety, filterProjectsBySociety, filterVehiclesBySociety } from './lib/navigation2027.js';
import {
  filterSignalsBySociety, orderSignalsForLens, buildWorkQueue2027, filterWorkItemsBySociety, WORK_BUCKETS
} from './lib/attention2027.js';
import { daysUntilAt } from './lib/date_alerts.js';
import { PROJECT_GROUPS } from './lib/project_groups.js';
import { COMMERCIAL_OPERATION_TYPES, classifyCommercial2027, commercialOperationType, nextCommercialKeyDate2027, mergeCommercialQuoteRows } from './lib/commercial2027.js';
import { quoteStore2027, canUseStandaloneQuotes2027 } from './lib/quote_store2027.js';
import QuoteWorkspace2027 from './views/QuoteWorkspace2027.js';
import AuthorizationDecision2027 from './views/AuthorizationDecision2027.js';
import {
  isAuthorizationInbox2027, participationAuthorizationState2027
} from './lib/authorization_workflow2027.js';
import { authorizationAction2027 } from './lib/supabase.js';
import { authorizersConfigured2027, AUTHORIZERS_DEPENDENCY_2027 } from './lib/authorizers2027.js';
import { getDashboardMetrics, KPI_DEFINITIONS } from './lib/dashboard_metrics.js';
import { formatBusinessDate } from './lib/business_dates.js';
import { fmt } from './lib/utils.js';
import { Badge } from './ui/primitives.js';
import InventoryCenter2027 from './views/InventoryCenter2027.js';
import SupplyCenter2027 from './views/SupplyCenter2027.js';
import { supplyFixtureData2027 } from './demo/fixtures_supply2027.js';
import { RUNTIME } from './lib/runtime.js';
import { stage1SurfaceState2027, STAGE1_LATER_MESSAGE } from './lib/release_stage1_2027.js';

const LENSES=['Dirección','Finanzas','Comercial','Operación'];
const AWARDED_STATUSES=new Set(['ganada','contrato','entrega','facturado']);
const DATE_FIELDS=[['Aclaraciones','fechaAclaraciones'],['Propuesta','fechaPropuesta'],['Fallo','fechaFallo']];

function usePersistentTab2027(scope,user,allowed,fallback){
  const userKey=user?.id||user?.email||'anon';
  const key='lp2027_tab_'+scope+'_'+userKey;
  const [value,setValueState]=useState(()=>{
    try{
      const saved=localStorage.getItem(key);
      return allowed.includes(saved)?saved:fallback;
    }catch(e){ return fallback; }
  });
  const setValue=next=>{
    const safe=allowed.includes(next)?next:fallback;
    setValueState(safe);
    try{localStorage.setItem(key,safe);}catch(e){}
  };
  return [allowed.includes(value)?value:fallback,setValue];
}

function useLens(user,profiles) {
  const profile=(profiles||[]).find(p=>p.id===user?.id||p.email===user?.email);
  const fallback=profile?.defaultLens || (user?.role==='admin'?'Dirección':'Operación');
  const key='lp_lens_'+(user?.id||user?.email||'anon');
  const [lens,setLens]=useState(()=>{
    try { const saved=localStorage.getItem(key); return LENSES.includes(saved)?saved:fallback; }
    catch(e){ return fallback; }
  });
  const change=v=>{
    setLens(v);
    try { localStorage.setItem(key,v); } catch(e) {}
  };
  return [lens,change];
}

function LensPicker({lens,onChange}) {
  return h('label',{style:{display:'flex',alignItems:'center',gap:6,fontSize:11,color:'var(--t2)'}},
    'Lente',
    h('select',{value:lens,onChange:e=>onChange(e.target.value),style:{width:'auto',padding:'7px 9px',fontSize:12,minHeight:36}},
      LENSES.map(x=>h('option',{key:x,value:x},x))
    )
  );
}

function openAction(item,onNav) {
  const a=item?.action;
  if(!a) return;
  if(a.view==='project_detail') onNav('project_detail',a.projId||item.projectId,a.projTab);
  else onNav(a.view,a.projId);
}

function fmtDate(v){
  return formatBusinessDate(v);
}

function MetaLine({item,showBucket=false}) {
  const parts=[];
  if(showBucket&&item.bucket) parts.push(item.bucket);
  if(item.society) parts.push(item.society);
  else if(item.society===null) parts.push('Sin clasificar');
  if(item.since) parts.push('Desde '+fmtDate(item.since));
  if(item.dueDate) parts.push('Límite '+fmtDate(item.dueDate));
  return parts.length?h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:4,lineHeight:1.4}},parts.join(' · ')):null;
}

function SignalRows({items,onNav,onDismissDate,onOpenItem,empty='Nada pendiente',readOnly=false,showBucket=false}) {
  if(!(items||[]).length) return h('div',{style:{padding:'10px 0',fontSize:12,color:'var(--t3)'}},empty);
  return h('div',{style:{display:'flex',flexDirection:'column',gap:6}},
    items.map(s=>h('div',{key:s.id||s.key,style:{display:'flex',gap:8,alignItems:'stretch',padding:'8px 10px',border:'1px solid var(--b2)',borderRadius:'var(--r)',background:'var(--bg1)',minWidth:0}},
      h('button',{onClick:()=>onOpenItem?onOpenItem(s):openAction(s,onNav),style:{flex:1,textAlign:'left',padding:'2px 0',border:'none',background:'transparent',cursor:'pointer',minWidth:0,minHeight:44}},
        h('div',{style:{fontSize:12,fontWeight:600,lineHeight:1.3}},s.title),
        h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:3,lineHeight:1.4}},s.cause),
        s.waitingOn&&h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:3}},'Espera de: '+s.waitingOn),
        h(MetaLine,{item:s,showBucket})
      ),
      !readOnly && onDismissDate && s.source?.type==='project_date' &&
        h('button',{title:'Descartar alerta de fecha',onClick:()=>onDismissDate(s),style:{padding:'0 10px',fontSize:13,minWidth:44,minHeight:44}},'✕')
    ))
  );
}

function Section({title,children,sub,open=true}) {
  return h('details',{className:'card',open,style:{marginBottom:12}},
    h('summary',{style:{cursor:'pointer',fontSize:14,fontWeight:600,minHeight:44,display:'flex',alignItems:'center'}},title),
    sub&&h('div',{style:{fontSize:11,color:'var(--t3)',margin:'0 0 10px',lineHeight:1.45}},sub),
    children
  );
}

function statusName(id){return STATUSES.find(s=>s.id===id)?.label||id||'Sin estatus';}

function nextKeyDate(project,now) {
  const options=DATE_FIELDS.map(([label,field])=>({label,date:project?.[field],days:project?.[field]?daysUntilAt(project[field],now):null}))
    .filter(x=>x.date&&x.days!==null&&x.days>=0)
    .sort((a,b)=>a.days-b.days);
  return options[0]||null;
}

function projectRow(p,onNav,extra) {
  return h('button',{key:p.id,onClick:()=>onNav('project_detail',p.id,'resumen'),style:{width:'100%',textAlign:'left',padding:'9px 10px',minHeight:44,marginBottom:5}},
    h('div',{style:{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}},
      h('span',{style:{fontSize:12,fontWeight:600,minWidth:0}},p.name||p.id),
      h(Badge,{statusId:p.status})
    ),
    extra&&h('div',{style:{fontSize:10,color:'var(--t2)',marginTop:4,lineHeight:1.4}},extra)
  );
}

function scopeKey(label){return label==='Sin clasificar'?null:label;}

export function Home2027({projects,vehicles,classicProjects,classicVehicles,companies,user,attention,profiles,societyFilter,onNav,onUpdateProject}) {
  const [classic,setClassic]=useState(false);
  const [lens,setLens]=useLens(user,profiles);
  const [focus,setFocus]=useState(null);
  const isAdmin=user?.role==='admin',now=new Date();
  const scopedProjects=filterProjectsBySociety(projects||[],societyFilter);
  const scopedVehicles=filterVehiclesBySociety(vehicles||[],projects||[],societyFilter);
  const scopeSignals=arr=>filterSignalsBySociety(arr||[],societyFilter);
  const decisions=orderSignalsForLens(scopeSignals(attention?.decisions||[]),lens,user,now);
  const auths=isAdmin?orderSignalsForLens(scopeSignals(attention?.authorizations||[]),lens,user,now):[];
  const stalled=orderSignalsForLens(scopeSignals(attention?.stalled||[]),lens,user,now);
  const commitments=orderSignalsForLens(scopeSignals([...(attention?.dates||[]),...(attention?.companyDocs||[])]),lens,user,now);

  const dismissDate=s=>{
    const p=(projects||[]).find(x=>x.id===s.projectId);
    if(!p||s.source?.type!=='project_date') return;
    const key=s.source.ref,current=p.alertasDescartadas||[];
    if(current.includes(key)) return;
    onUpdateProject&&onUpdateProject({...p,alertasDescartadas:[...current,key]});
  };

  if(classic&&isAdmin) return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12,gap:8,flexWrap:'wrap'}},
      h('button',{onClick:()=>setClassic(false),style:{fontSize:12,minHeight:44}},'← Inicio 2027'),
      h(LensPicker,{lens,onChange:setLens})
    ),
    h(Dashboard,{projects:classicProjects,vehicles:classicVehicles,companies,onNav,onUpdate:onUpdateProject})
  );

  const societyCards=societyFilter==='Global'
    ? ['BROKING','SATHRI',...(isAdmin&&(projects||[]).some(p=>projectSociety(p)===null)?['Sin clasificar']:[])]
    : [societyFilter];

  const situation=h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:8}},
    societyCards.map(label=>{
      const key=scopeKey(label);
      const ps=(projects||[]).filter(p=>projectSociety(p)===key);
      const work=(attention?.work?.items||[]).filter(i=>i.society===key);
      const groups=[
        ['Proyecciones','proyecciones'],['Nuestros','nuestros'],['Cerradas','cerradas']
      ];
      return h('div',{key:label,style:{border:'1px solid var(--b2)',borderRadius:'var(--r)',padding:10,minWidth:0}},
        h('div',{style:{fontSize:13,fontWeight:700,marginBottom:8}},label),
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:5}},
          groups.map(([name,g])=>h('button',{key:g,onClick:()=>setFocus({title:label+' — '+name,items:ps.filter(p=>PROJECT_GROUPS[g].includes(p.status))}),style:{padding:8,textAlign:'left',minHeight:44,fontSize:10}},
            name,h('div',{style:{fontSize:18,fontWeight:700,marginTop:2}},String(ps.filter(p=>PROJECT_GROUPS[g].includes(p.status)).length))
          )),
          h('button',{onClick:()=>onNav('work'),style:{padding:8,textAlign:'left',minHeight:44,fontSize:10}},
            'Mi trabajo',h('div',{style:{fontSize:18,fontWeight:700,marginTop:2}},String(work.length))
          )
        )
      );
    })
  );

  const opportunities=scopedProjects.filter(p=>PROJECT_GROUPS.proyecciones.includes(p.status));
  const opportunityGroups={};
  opportunities.forEach(p=>{
    const type=(typeof p.tipoOperacion==='string'&&p.tipoOperacion.trim())?p.tipoOperacion.trim():'Sin tipo';
    if(!opportunityGroups[type]) opportunityGroups[type]=[];
    opportunityGroups[type].push(p);
  });

  const awarded=scopedProjects.filter(p=>AWARDED_STATUSES.has(p.status));
  const deliveryRows=awarded.map(p=>{
    const vs=scopedVehicles.filter(v=>v.projectId===p.id);
    const pending=vs.filter(v=>!v.actaEntrega?.fechaEntrega).length;
    return {project:p,total:vs.length,pending};
  });
  const deliveryPending=deliveryRows.filter(x=>x.pending>0);

  const dueBuckets={
    'Vencido':commitments.filter(s=>s.dueDate&&daysUntilAt(s.dueDate,now)<0),
    '7 días':commitments.filter(s=>{const d=s.dueDate?daysUntilAt(s.dueDate,now):null;return d!==null&&d>=0&&d<=7;}),
    '30 días':commitments.filter(s=>{const d=s.dueDate?daysUntilAt(s.dueDate,now):null;return d!==null&&d>7&&d<=30;})
  };

  const metrics=isAdmin?getDashboardMetrics(scopedProjects,scopedVehicles):null;

  return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10,flexWrap:'wrap',marginBottom:14}},
      h('div',null,h('div',{className:'page-title'},'Inicio'),h('div',{style:{fontSize:12,color:'var(--t2)',marginTop:3}},'Dirección y operación sobre datos existentes. La lente ordena prioridades; nunca oculta asuntos.')),
      h('div',{style:{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}},h(LensPicker,{lens,onChange:setLens}),isAdmin&&h('details',null,h('summary',{style:{fontSize:11,cursor:'pointer'}},'Opciones de administrador'),h('button',{onClick:()=>setClassic(true),style:{fontSize:11,minHeight:44}},'Vista clásica')))
    ),

    h(Section,{title:'1. Situación general'},situation),
    focus&&h(Section,{title:focus.title},(focus.items||[]).length?h('div',null,focus.items.map(p=>projectRow(p,onNav))):h('div',{style:{fontSize:12,color:'var(--t3)'}},'Nada pendiente')),

    h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(320px,1fr))',gap:12,alignItems:'start'}},
      h('div',null,
        h(Section,{title:'2. Oportunidades y licitaciones',sub:'Clasificación por tipoOperacion existente; un valor ausente permanece “Sin tipo”.'},
          Object.keys(opportunityGroups).length?h('div',null,Object.entries(opportunityGroups).map(([type,list])=>
            h('div',{key:type,style:{marginBottom:10}},
              h('div',{style:{fontSize:11,fontWeight:700,marginBottom:5}},type+' · '+list.length),
              list.map(p=>{const next=nextKeyDate(p,now);return projectRow(p,onNav,next?(next.label+': '+next.date+' · '+statusName(p.status)):('Sin fecha próxima · '+statusName(p.status)));})
            )
          )):h('div',{style:{fontSize:12,color:'var(--t3)'}},'Nada pendiente')
        ),

        h(Section,{title:'3. Adjudicados y en ejecución',sub:'No existe un campo de fecha comprometida de entrega; no se infiere.'},
          awarded.length?h('div',null,deliveryRows.map(({project:p,total,pending})=>projectRow(
            p,onNav,
            statusName(p.status)+(p.fechaContrato?' · Contrato '+p.fechaContrato:'')+' · '+pending+' de '+total+' vehículo(s) sin acta de entrega'
          ))):h('div',{style:{fontSize:12,color:'var(--t3)'}},'Nada pendiente')
        ),

        h(Section,{title:'5. Próximos compromisos y entregas',sub:'Fechas de proyecto y documentos usan reglas existentes. Las entregas sin fecha comprometida se muestran aparte.'},
          h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:8}},
            Object.entries(dueBuckets).map(([label,items])=>h('div',{key:label},
              h('div',{style:{fontSize:11,fontWeight:700,marginBottom:5}},label+' · '+items.length),
              h(SignalRows,{items,onNav,onDismissDate:dismissDate})
            ))
          ),
          h('div',{style:{fontSize:11,fontWeight:700,margin:'12px 0 5px'}},'Entregas pendientes sin fecha comprometida · '+deliveryPending.length),
          deliveryPending.length?h('div',null,deliveryPending.map(({project:p,total,pending})=>projectRow(p,onNav,pending+' de '+total+' vehículo(s) sin acta de entrega'))):h('div',{style:{fontSize:12,color:'var(--t3)'}},'Nada pendiente')
        )
      ),

      h('div',null,
        h(Section,{title:'4. Operaciones detenidas y motivos',sub:'Solo bloqueos explícitos: cambios/rechazos, firma rechazada, CRITICO documental o fecha vencida sin avance.'},
          h(SignalRows,{items:stalled,onNav})
        ),

        h(Section,{title:'6. Decisiones que requieren atención'},
          h('div',{style:{fontSize:11,fontWeight:700,marginBottom:5}},'Tus decisiones · '+decisions.length),
          h(SignalRows,{items:decisions,onNav}),
          isAdmin&&h('div',{style:{marginTop:12}},
            h('div',{style:{fontSize:11,fontWeight:700,marginBottom:5}},'Esperan autorización · '+auths.length),
            h(SignalRows,{items:auths,onNav})
          )
        ),

        isAdmin&&h(Section,{title:'7. Indicadores económicos existentes',sub:'Montos estimados capturados en cada proyecto — no provienen del motor financiero'},
          h('div',{style:{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:8}},
            [
              ['Ganadas',fmt(metrics.wonAmount)+(metrics.wonEstimatedCount?' (estim.)':''),KPI_DEFINITIONS.won],
              ['Pipeline',fmt(metrics.pipelineAmount),KPI_DEFINITIONS.pipeline],
              ['Conversión',metrics.conversionRate+'%',KPI_DEFINITIONS.conversion],
              ['Proyectos activos',String(metrics.activeProjects.length)],
              ['Vehículos',String(metrics.totalVehicles)],
              ['Vehículos sin facturar',String(metrics.unbilledVehicles)]
            ].map(([label,value,definition])=>h('div',{key:label,title:definition,style:{border:'1px solid var(--b2)',borderRadius:'var(--r)',padding:10}},
              h('div',{style:{fontSize:10,color:'var(--t3)'}},label),
              h('div',{style:{fontSize:18,fontWeight:700,marginTop:3}},value),
              definition&&h('details',null,h('summary',{style:{fontSize:11,cursor:'pointer'}},'Definición'),h('div',{style:{fontSize:12}},definition))
            ))
          )
        )
      )
    )
  );
}

export function Work2027({projects,companies,user,profiles,attention,inboxItems,societyFilter,onUpdateProject,onNav,onSeenChange,inboxReady,inboxError,identityAliases=[]}) {
  const [tab,setTab]=usePersistentTab2027('work',user,['queue','inbox','firmas'],'queue');
  const [viewAs,setViewAs]=useState(user?.email||user?.name||'');
  const [selectedAuthId,setSelectedAuthId]=useState(null);
  const isAdmin=user?.role==='admin';
  const people=(profiles||[]).length?profiles:[user].filter(Boolean);
  const target=people.find(p=>p.email===viewAs||p.name===viewAs)||user;
  const readOnly=isAdmin&&target&&(target.email||target.name)!==(user.email||user.name);
  const work=readOnly?buildWorkQueue2027({projects,inboxItems,user:target}):(attention?.work||buildWorkQueue2027({projects,inboxItems,user:target}));
  const items=filterWorkItemsBySociety(work.items||[],societyFilter);
  const upcoming=filterWorkItemsBySociety(work.upcoming||[],societyFilter);
  const byBucket=Object.fromEntries(WORK_BUCKETS.map(b=>[b,items.filter(i=>i.bucket===b)]));

  const openQueueItem=s=>{
    if(s?.source?.type==='inbox'){
      const item=(inboxItems||[]).find(i=>i.id===s.source.ref);
      if(item&&isAuthorizationInbox2027(item)){setSelectedAuthId(item.id);return;}
    }
    openAction(s,onNav);
  };
  const selectedAuth=(inboxItems||[]).find(i=>i.id===selectedAuthId)||null;

  const dismiss=s=>{
    if(readOnly||s.source?.type!=='project_date') return;
    const p=(projects||[]).find(x=>x.id===s.projectId); if(!p)return;
    const key=s.source.ref,current=p.alertasDescartadas||[]; if(current.includes(key))return;
    onUpdateProject&&onUpdateProject({...p,alertasDescartadas:[...current,key]});
  };

  return h('div',null,
    h('div',{style:{display:'flex',gap:8,marginBottom:14,flexWrap:'wrap',alignItems:'center'}},
      h('button',{className:tab==='queue'?'bp':'',onClick:()=>{setTab('queue');onSeenChange&&onSeenChange();},style:{minHeight:44}},'Mi cola'),
      h('button',{className:tab==='inbox'?'bp':'',onClick:()=>setTab('inbox'),style:{minHeight:44}},'Inbox'),
      h('button',{className:tab==='firmas'?'bp':'',onClick:()=>setTab('firmas'),style:{minHeight:44}},'Firmas'),
      isAdmin&&tab==='queue'&&h('label',{style:{marginLeft:'auto',display:'flex',gap:6,alignItems:'center',fontSize:11,color:'var(--t2)'}},
        'Ver como:',
        h('select',{value:viewAs,onChange:e=>setViewAs(e.target.value),style:{width:'auto',fontSize:12,padding:'7px 8px',minHeight:36}},
          people.map(p=>h('option',{key:p.id||p.email,value:p.email||p.name},p.name||p.email))
        )
      )
    ),
    readOnly&&tab==='queue'&&h('div',{style:{fontSize:11,color:'var(--t2)',marginBottom:10}},'Vista de otro integrante — solo lectura.'),
    tab==='firmas'?h(FirmasView,{projects,companies,user,onUpdateProject,onNav}):
    tab==='inbox'?h(Inbox,{key:user?.id,user,onNav,projects,sharedItems:inboxReady?inboxItems:null,sharedError:inboxError,onRefresh:onSeenChange,identityAliases}):
    h('div',null,
      selectedAuth&&h(AuthorizationDecision2027,{
        item:selectedAuth,inboxItems,projects,user,readOnly,onRefresh:onSeenChange,onClose:()=>setSelectedAuthId(null)
      }),
      h(Section,{title:'Próximo a vencer · '+upcoming.length,sub:'Vista de tiempo sobre las mismas bandejas; no suma asuntos nuevos.'},
        h(SignalRows,{items:upcoming,onNav,onDismissDate:dismiss,onOpenItem:openQueueItem,readOnly,showBucket:true})
      ),
      WORK_BUCKETS.map(bucket=>h(Section,{key:bucket,title:bucket+' · '+byBucket[bucket].length},
        h(SignalRows,{items:byBucket[bucket],onNav,onDismissDate:dismiss,onOpenItem:openQueueItem,readOnly})
      )),
      h('div',{style:{fontSize:11,color:'var(--t3)',padding:'4px 2px 14px'}},'Inbox y Firmas abren la herramienta de origen. El esquema actual no ofrece una ruta para enfocar automáticamente un ítem exacto dentro de esas vistas.')
    )
  );
}

export function Commercial2027({ projects, allProjects, vehicles, companies, config, onSaveConfig, inboxItems=[], onInboxRefresh, societyFilter, onNav, onUpdate, user }) {
  const isAdmin=user?.role==='admin';
  const standaloneEnabled=canUseStandaloneQuotes2027(user);
  const tabs=isAdmin?['Oportunidades','Licitaciones','Cotizaciones']:['Oportunidades','Licitaciones'];
  const [tab,setTab]=usePersistentTab2027('commercial',user,tabs,'Oportunidades');
  const [typeFilter,setTypeFilter]=useState('Todos');
  const [selected,setSelected]=useState(null);
  const [standalone,setStandalone]=useState(()=>standaloneEnabled?(quoteStore2027.list(user).data||[]):[]);
  const {opportunities,tenders,projectQuotes}=classifyCommercial2027(projects||[],new Date());
  const visibleOpps=typeFilter==='Todos'?opportunities:opportunities.filter(p=>commercialOperationType(p)===typeFilter);
  const visibleStandalone=(standalone||[]).filter(q=>{
    if(!societyFilter||societyFilter==='Global') return true;
    if(societyFilter==='Sin clasificar') return !q.sociedad;
    return q.sociedad===societyFilter;
  });
  const quoteRows=mergeCommercialQuoteRows(projectQuotes,visibleStandalone);
  const sourceProjects=allProjects||projects||[];
  const refreshStandalone=()=>setStandalone(standaloneEnabled?(quoteStore2027.list(user).data||[]):[]);
  const authConfigured=authorizersConfigured2027();

  const requestParticipation=async project=>{
    try{
      await authorizationAction2027('request_participation',{projectId:project.id});
      await onInboxRefresh?.();
    }catch(e){alert(e?.message||String(e));}
  };

  const createStandalone=()=>{
    const society=['BROKING','SATHRI'].includes(societyFilter)?societyFilter:'';
    const r=quoteStore2027.create(user,{sociedad:society,clienteNombre:''});
    if(!r.ok){alert(r.error);return;}
    refreshStandalone();
    setSelected({kind:'standalone',id:r.data.id});
  };
  const updateStandalone=(id,patch)=>{
    const r=quoteStore2027.update(user,id,patch);
    if(!r.ok){alert(r.error);return false;}
    refreshStandalone();return true;
  };
  const linkStandalone=async(id,projectId)=>{
    const p=sourceProjects.find(x=>x.id===projectId);
    const r=quoteStore2027.linkToProject(user,id,p);
    if(!r.ok){alert(r.error);return;}
    await onUpdate(r.project);
    refreshStandalone();
    setSelected({kind:'project',id:r.project.id});
  };

  if(selected&&isAdmin){
    const record=selected.kind==='standalone'?(standalone||[]).find(q=>q.id===selected.id):null;
    const project=selected.kind==='project'?sourceProjects.find(p=>p.id===selected.id):null;
    return h(QuoteWorkspace2027,{
      kind:selected.kind,record,project,projects:sourceProjects,companies,config,user,onSaveConfig,onNav,
      inboxItems,onInboxRefresh,
      onUpdateProject:onUpdate,onUpdateStandalone:updateStandalone,onLink:linkStandalone,onBack:()=>setSelected(null)
    });
  }

  return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10,flexWrap:'wrap',marginBottom:14}},
      h('div',null,
        h('div',{className:'page-title'},'Comercial'),
        h('div',{style:{fontSize:12,color:'var(--t2)',marginTop:3}},'Oportunidades, licitaciones y cotizaciones sin etapas artificiales · '+(societyFilter||'Global'))
      ),
      h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},
        h('button',{onClick:()=>onNav('project_new','opportunity'),style:{minHeight:44}},'Nueva oportunidad'),
        h('button',{onClick:()=>onNav('project_new','tender'),style:{minHeight:44}},'Nueva licitación'),
        isAdmin&&standaloneEnabled&&h('button',{className:'bp',onClick:createStandalone,style:{minHeight:44}},'Nueva cotización')
      )
    ),
    h('div',{style:{display:'flex',gap:6,borderBottom:'1px solid var(--b1)',marginBottom:14,overflowX:'auto'}},
      tabs.map(x=>h('button',{key:x,className:tab===x?'bp':'',onClick:()=>setTab(x),style:{minHeight:44,whiteSpace:'nowrap'}},x))
    ),

    tab==='Oportunidades'&&h('div',null,
      h('div',{className:'card',style:{marginBottom:12,padding:12}},
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Tipo de operación'),
        h('select',{value:typeFilter,onChange:e=>setTypeFilter(e.target.value),style:{marginTop:5,maxWidth:260}},
          ['Todos',...COMMERCIAL_OPERATION_TYPES].map(x=>h('option',{key:x,value:x},x))
        )
      ),
      visibleOpps.length?h('div',{className:'card'},visibleOpps.map(p=>projectRow(p,onNav,commercialOperationType(p)+' · '+statusName(p.status)))):h('div',{className:'card',style:{padding:18,color:'var(--t3)'}},'Nada pendiente')
    ),

    tab==='Licitaciones'&&h('div',{className:'card'},
      tenders.length?tenders.map(p=>{
        const next=nextCommercialKeyDate2027(p,new Date());
        const part=participationAuthorizationState2027(p.id,inboxItems);
        const labels={no_solicitada:'No solicitada',pendiente:'Pendiente',autorizada:'Autorizada',devuelta:'Devuelta',rechazada:'Rechazada'};
        const mayRequest=isAdmin&&authConfigured&&['no_solicitada','devuelta','rechazada'].includes(part.state);
        return h('div',{key:p.id,style:{display:'flex',gap:8,alignItems:'stretch',padding:'7px 0',borderBottom:'1px solid var(--b3)',flexWrap:'wrap'}},
          h('button',{onClick:()=>onNav('project_detail',p.id,'resumen'),style:{flex:'1 1 300px',textAlign:'left',padding:'8px 10px',minHeight:44}},
            h('div',{style:{fontSize:12,fontWeight:600}},p.name||p.id),
            h('div',{style:{fontSize:10,color:'var(--t2)',marginTop:4}},
              (p.numLicitacion||'Sin número')+' · '+(next?(next.label+' '+next.date):'Sin fecha próxima')+' · '+statusName(p.status)
            ),
            isAdmin&&h('div',{style:{fontSize:10,color:'var(--t2)',marginTop:3}},'Participación DF-001: '+labels[part.state])
          ),
          mayRequest&&h('button',{className:'bp',onClick:()=>requestParticipation(p),style:{minHeight:44,alignSelf:'center'}},'Solicitar autorización de participación'),
          isAdmin&&!authConfigured&&h('div',{style:{fontSize:10,color:'var(--t3)',alignSelf:'center',maxWidth:260}},STAGE1_LATER_MESSAGE+' · '+AUTHORIZERS_DEPENDENCY_2027)
        );
      }):h('div',{style:{padding:18,color:'var(--t3)'}},'Nada pendiente')
    ),

    isAdmin&&tab==='Cotizaciones'&&h('div',null,
      h('div',{className:'card',style:{marginBottom:12,padding:12,fontSize:11,color:'var(--t2)'}},
        'Regla de presentación: una cotización de proyecto aparece si tiene folio o alguna partida activa con cantidad mayor que 0. Las cotizaciones independientes solo existen en Preview hasta 003D.'
      ),
      quoteRows.length?h('div',{className:'card'},quoteRows.map(q=>{
        const linkedProject=q.kind==='standalone'&&q.projectId?sourceProjects.find(p=>p.id===q.projectId):null;
        const title=q.kind==='standalone'?(q.clienteNombre||'Cliente sin nombre'):(q.projectName||q.projectId);
        const status=q.kind==='standalone'?(q.projectId?'Vinculada a: '+(linkedProject?.name||q.projectId):'Independiente'):'Vinculada a: '+q.projectName;
        return h('button',{key:q.key,onClick:()=>q.kind==='standalone'&&q.projectId?setSelected({kind:'project',id:q.projectId}):setSelected({kind:q.kind,id:q.kind==='standalone'?q.quoteId:q.projectId}),style:{width:'100%',textAlign:'left',padding:'10px 12px',minHeight:44,marginBottom:5}},
          h('div',{style:{fontSize:12,fontWeight:600}},q.folio+' · '+title),
          h('div',{style:{fontSize:10,color:'var(--t2)',marginTop:3}},status+(q.society?' · '+q.society:''))
        );
      })):h('div',{className:'card',style:{padding:18,color:'var(--t3)'}},'No hay cotizaciones visibles')
    )
  );
}
export function Inventory2027({ vehicles, projects, onNav, user }) {
  const productionDeferred=stage1SurfaceState2027('inventory_new',RUNTIME).deferred;
  const inventoryTabs=['Existencias','Movimientos','Compras','Recepciones'];
  const [tab,setTab]=usePersistentTab2027('inventory',user,inventoryTabs,'Existencias');
  const supplySeed=supplyFixtureData2027();
  const supplyStorageKey='lp2027_pkg02_supply_preview_v1';
  const initialSupply=()=>{
    try{
      const raw=localStorage.getItem(supplyStorageKey);
      if(raw){
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed?.standalone)&&Array.isArray(parsed?.receipts)) return parsed;
      }
    }catch(e){}
    return {
      standalone:supplySeed.standalonePurchaseOrders.map(x=>structuredClone(x)),
      receipts:supplySeed.receipts.map(x=>structuredClone(x))
    };
  };
  const seedState=initialSupply();
  const [standalone,setStandaloneState]=useState(()=>seedState.standalone);
  const [receipts,setReceiptsState]=useState(()=>seedState.receipts);
  const persistSupply=(nextStandalone,nextReceipts)=>{
    try{localStorage.setItem(supplyStorageKey,JSON.stringify({standalone:nextStandalone,receipts:nextReceipts}));}catch(e){}
  };
  const setStandalone=updater=>setStandaloneState(prev=>{
    const next=typeof updater==='function'?updater(prev):updater;
    persistSupply(next,receipts);
    return next;
  });
  const setReceipts=updater=>setReceiptsState(prev=>{
    const next=typeof updater==='function'?updater(prev):updater;
    persistSupply(standalone,next);
    return next;
  });
  const inventoryTab=tab==='Existencias'||tab==='Movimientos';
  if(productionDeferred){
    return h('div',null,
      h('div',{className:'page-title'},'Inventario y abastecimiento'),
      h('div',{className:'card',style:{padding:18,marginTop:12}},
        h('div',{style:{fontSize:14,fontWeight:700}},STAGE1_LATER_MESSAGE),
        h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:5}},'La persistencia productiva de abastecimiento, recepciones, reservas y movimientos se activa módulo por módulo en la Etapa 2.')
      )
    );
  }
  return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,marginBottom:10,flexWrap:'wrap'}},
      h('div',null,h('h2',{style:{margin:'0 0 4px'}},'Inventario y abastecimiento'),h('div',{style:{fontSize:12,color:'var(--t2)'}},'Preview PKG-02 — OC = compromiso; recepción = ingreso físico; inventario = existencias. Persistencia productiva OFF.'))
    ),
    h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:12}},
      inventoryTabs.map(x=>h('button',{key:x,className:tab===x?'bp':'',onClick:()=>setTab(x),style:{minHeight:44}},x))
    ),
    inventoryTab
      ? h(InventoryCenter2027,{vehicles,projects,user,mode:tab==='Movimientos'?'movimientos':'existencias'})
      : h(SupplyCenter2027,{projects,user,mode:tab==='Recepciones'?'recepciones':'compras',standalone,setStandalone,receipts,setReceipts})
  );
}
