// LP-2027-DEV-002 — superficies de lectura 2027; no crean estado de negocio paralelo.
import { h, useState } from './lib/core.js';
import { ProjectsList } from './views/Projects.js';
import Dashboard from './views/Dashboard.js';
import { Inbox } from './views/Inbox.js';
import FirmasView from './views/Firmas.js';
import { FINAL_STATUS, STATUSES } from './lib/constants.js';
import { projectSociety } from './lib/navigation2027.js';
import {
  filterSignalsBySociety, signalBelongsToPerson, selectUserDecisions, sortSignals
} from './lib/attention2027.js';
import { daysUntilAt } from './lib/date_alerts.js';

const LENSES=['Dirección','Finanzas','Operación','Mis asuntos'];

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
    h('select',{value:lens,onChange:e=>onChange(e.target.value),style:{width:'auto',padding:'5px 8px',fontSize:12}},
      LENSES.map(x=>h('option',{key:x,value:x},x))
    )
  );
}

function openSignal(s,onNav) {
  if(!s?.action) return;
  if(s.action.view==='project_detail') onNav('project_detail',s.action.projId||s.projectId,s.action.projTab);
  else onNav(s.action.view,s.action.projId);
}

function SignalRows({items,onNav,onDismissDate,empty='Nada pendiente',readOnly=false}) {
  if(!(items||[]).length) return h('div',{style:{padding:'12px 0',fontSize:12,color:'var(--t3)'}},empty);
  return h('div',{style:{display:'flex',flexDirection:'column',gap:7}},
    items.map(s=>h('div',{key:s.id,style:{display:'flex',gap:10,alignItems:'flex-start',padding:'9px 10px',border:'1px solid var(--b2)',borderRadius:8,background:'var(--bg1)'}},
      h('button',{onClick:()=>openSignal(s,onNav),style:{flex:1,textAlign:'left',padding:0,border:'none',background:'transparent',cursor:'pointer',minWidth:0}},
        h('div',{style:{fontSize:12,fontWeight:600}},s.title),
        h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:3,lineHeight:1.35}},s.cause),
        s.waitingOn&&h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:3}},'Espera de: '+s.waitingOn)
      ),
      !readOnly && onDismissDate && s.source?.type==='project_date' &&
        h('button',{title:'Descartar alerta de fecha',onClick:()=>onDismissDate(s),style:{padding:'2px 7px',fontSize:12}},'✕')
    ))
  );
}

function Section({title,children,sub}) {
  return h('div',{className:'card',style:{marginBottom:14}},
    h('div',{style:{fontSize:14,fontWeight:600,marginBottom:sub?3:10}},title),
    sub&&h('div',{style:{fontSize:11,color:'var(--t3)',marginBottom:10}},sub),
    children
  );
}

function lensSignals(signals,lens,user) {
  const list=signals||[];
  if(lens==='Mis asuntos') return list.filter(s=>signalBelongsToPerson(s,user)||s.kind==='decision');
  if(lens==='Finanzas') return list.filter(s=>['decision','authorization','finance_followup'].includes(s.kind));
  if(lens==='Operación') return list.filter(s=>['date_alert','doc_health','company_doc','stalled'].includes(s.kind));
  return list;
}

function stageCounts(projects) {
  const m={};
  (projects||[]).filter(p=>!FINAL_STATUS.includes(p.status)).forEach(p=>{m[p.status]=(m[p.status]||0)+1;});
  return m;
}

export function Home2027({projects,vehicles,classicProjects,classicVehicles,companies,user,attention,profiles,societyFilter,onNav,onUpdateProject}) {
  const [classic,setClassic]=useState(false);
  const [lens,setLens]=useLens(user,profiles);
  const [focus,setFocus]=useState(null);
  const isAdmin=user?.role==='admin';
  const scope=arr=>filterSignalsBySociety(arr||[],societyFilter);
  const scopedAll=scope(attention?.signals||[]);
  const top=sortSignals(lensSignals(scopedAll,lens,user)).slice(0,10);
  const dates=scope([...(attention?.dates||[]),...(attention?.companyDocs||[])]);
  const decisions=scope(attention?.decisions||[]);
  const auths=scope(attention?.authorizations||[]);
  const stalled=scope(attention?.stalled||[]);
  const now=new Date();

  const dismissDate=s=>{
    const p=(projects||[]).find(x=>x.id===s.projectId);
    if(!p||s.source?.type!=='project_date') return;
    const key=s.source.ref;
    const current=p.alertasDescartadas||[];
    if(current.includes(key)) return;
    onUpdateProject&&onUpdateProject({...p,alertasDescartadas:[...current,key]});
  };

  if(classic) return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12,gap:8}},
      h('button',{onClick:()=>setClassic(false),style:{fontSize:12}},'← Inicio 2027'),
      h(LensPicker,{lens,onChange:setLens})
    ),
    h(Dashboard,{projects:classicProjects,vehicles:classicVehicles,companies,onNav,onUpdate:onUpdateProject})
  );

  const groups=[
    {key:'BROKING',label:'BROKING'},
    {key:'SATHRI',label:'SATHRI'}
  ];
  if(isAdmin&&(projects||[]).some(p=>projectSociety(p)===null)) groups.push({key:null,label:'Sin clasificar'});
  const visibleGroups=societyFilter==='Global'?groups:groups.filter(g=>g.key===societyFilter);

  const cardFor=g=>{
    const ps=(projects||[]).filter(p=>projectSociety(p)===g.key&&!FINAL_STATUS.includes(p.status));
    const sc=stageCounts(ps);
    const sig=(attention?.signals||[]).filter(s=>s.society===g.key);
    const due=[...(attention?.dates||[]),...(attention?.companyDocs||[])].filter(s=>s.society===g.key);
    const st=(attention?.stalled||[]).filter(s=>s.society===g.key);
    const au=(attention?.authorizations||[]).filter(s=>s.society===g.key);
    const setSignalFocus=(title,items)=>setFocus({title,items,type:'signals'});
    return h('div',{key:g.label,className:'card',style:{minWidth:0}},
      h('div',{style:{fontSize:15,fontWeight:700,marginBottom:10}},g.label),
      h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:5}},'PROYECTOS ACTIVOS POR ETAPA'),
      Object.keys(sc).length?h('div',{style:{display:'flex',gap:5,flexWrap:'wrap',marginBottom:12}},
        Object.entries(sc).map(([status,n])=>{
          const label=STATUSES.find(x=>x.id===status)?.label||status;
          return h('button',{key:status,onClick:()=>setFocus({title:g.label+' — '+label,items:ps.filter(p=>p.status===status),type:'projects'}),style:{fontSize:10,padding:'3px 7px'}},label+' '+n);
        })
      ):h('div',{style:{fontSize:11,color:'var(--t3)',marginBottom:12}},'Nada pendiente'),
      h('div',{style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}},
        h('button',{onClick:()=>setSignalFocus(g.label+' — Requieren atención',sig),style:{fontSize:11,padding:8,textAlign:'left'}},'Atención ',h('strong',null,sig.length)),
        h('button',{onClick:()=>setSignalFocus(g.label+' — Vencimientos',due),style:{fontSize:11,padding:8,textAlign:'left'}},'Vencimientos ',h('strong',null,due.length)),
        h('button',{onClick:()=>setSignalFocus(g.label+' — Detenidas',st),style:{fontSize:11,padding:8,textAlign:'left'}},'Detenidas ',h('strong',null,st.length)),
        isAdmin
          ? h('button',{onClick:()=>setSignalFocus(g.label+' — Esperan autorización',au),style:{fontSize:11,padding:8,textAlign:'left'}},'Autorización ',h('strong',null,au.length))
          : h('div',{style:{fontSize:10,padding:8,color:'var(--t3)',border:'1px solid var(--b2)',borderRadius:6}},'Autorización: según rol')
      )
    );
  };

  const dueBuckets={
    'Vencido':dates.filter(s=>s.dueDate&&daysUntilAt(s.dueDate,now)<0),
    '7 días':dates.filter(s=>{const d=s.dueDate?daysUntilAt(s.dueDate,now):null;return d!==null&&d>=0&&d<=7;}),
    '30 días':dates.filter(s=>{const d=s.dueDate?daysUntilAt(s.dueDate,now):null;return d!==null&&d>7&&d<=30;})
  };

  return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10,flexWrap:'wrap',marginBottom:14}},
      h('div',null,h('div',{className:'page-title'},'Inicio'),h('div',{style:{fontSize:12,color:'var(--t2)',marginTop:3}},'Qué requiere atención, decisión o seguimiento ahora.')),
      h('div',{style:{display:'flex',gap:8,alignItems:'center'}},h(LensPicker,{lens,onChange:setLens}),h('button',{onClick:()=>setClassic(true),style:{fontSize:11}},'Vista clásica'))
    ),
    h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10,marginBottom:14}},visibleGroups.map(cardFor)),
    focus&&h(Section,{title:focus.title},focus.type==='projects'
      ? ((societyFilter==='Global'?focus.items:focus.items.filter(p=>projectSociety(p)===societyFilter)).length?h('div',{style:{display:'flex',flexDirection:'column',gap:6}},(societyFilter==='Global'?focus.items:focus.items.filter(p=>projectSociety(p)===societyFilter)).map(p=>h('button',{key:p.id,onClick:()=>onNav('project_detail',p.id),style:{textAlign:'left',padding:'8px 10px'}},p.name||p.id))):h('div',{style:{fontSize:12,color:'var(--t3)'}},'Nada pendiente'))
      : h(SignalRows,{items:scope(focus.items),onNav,onDismissDate:dismissDate})
    ),
    h(Section,{title:'Requieren atención',sub:'Las 10 señales principales para la lente '+lens+'.'},h(SignalRows,{items:top,onNav,onDismissDate:dismissDate})),
    h(Section,{title:'Decisiones que debes tomar'},h(SignalRows,{items:decisions,onNav})),
    isAdmin&&h(Section,{title:'Esperan autorización'},h(SignalRows,{items:auths,onNav})),
    h(Section,{title:'Próximos vencimientos'},
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}},
        Object.entries(dueBuckets).map(([label,items])=>h('div',{key:label},
          h('div',{style:{fontSize:11,fontWeight:700,marginBottom:6}},label+' · '+items.length),
          h(SignalRows,{items,onNav,onDismissDate:dismissDate})
        ))
      )
    ),
    h(Section,{title:'Detenidas y por qué',sub:'Solo reglas explícitas; no se infieren causas.'},h(SignalRows,{items:stalled,onNav})),
    isAdmin&&h(Section,{title:'Equipo',sub:'Carga derivada de responsable, Inbox y Firmas.'},
      (attention?.team||[]).length?h('div',{style:{overflowX:'auto'}},h('table',{style:{fontSize:12}},
        h('thead',null,h('tr',null,['PERSONA','PROYECTOS','ASIGNADOS','ESPERA RESPUESTA','FIRMAS','TOTAL'].map(x=>h('th',{key:x,style:{textAlign:'left',padding:'6px'}},x)))),
        h('tbody',null,(attention.team||[]).map(r=>h('tr',{key:r.person},
          [r.person,r.projects,r.inboxAssigned,r.createdWaiting,r.signatures,r.total].map((v,i)=>h('td',{key:i,style:{padding:'7px 6px',borderTop:'1px solid var(--b3)'}},String(v)))
        )))
      )):h('div',{style:{fontSize:12,color:'var(--t3)'}},'Nada pendiente')
    )
  );
}

export function Work2027({projects,companies,user,profiles,attention,inboxItems,societyFilter,onUpdateProject,onNav,onSeenChange}) {
  const [tab,setTab]=useState('queue');
  const [viewAs,setViewAs]=useState(user?.email||user?.name||'');
  const isAdmin=user?.role==='admin';
  const people=(profiles||[]).length?profiles:[user].filter(Boolean);
  const target=people.find(p=>p.email===viewAs||p.name===viewAs)||user;
  const readOnly=isAdmin&&target&&(target.email||target.name)!==(user.email||user.name);
  const scoped=arr=>filterSignalsBySociety(arr||[],societyFilter);
  const personal=scoped(attention?.signals||[]).filter(s=>s.kind!=='decision'&&signalBelongsToPerson(s,target));
  const targetDecisions=scoped(selectUserDecisions(inboxItems||[],target,projects));
  const queue=sortSignals([...personal,...targetDecisions]);
  const now=new Date();
  const overdue=queue.filter(s=>s.dueDate&&daysUntilAt(s.dueDate,now)<=0);
  const week=queue.filter(s=>{const d=s.dueDate?daysUntilAt(s.dueDate,now):null;return d!==null&&d>0&&d<=7;});
  const later=queue.filter(s=>!overdue.includes(s)&&!week.includes(s));

  const dismiss=s=>{
    if(readOnly||s.source?.type!=='project_date') return;
    const p=(projects||[]).find(x=>x.id===s.projectId); if(!p)return;
    const key=s.source.ref,current=p.alertasDescartadas||[]; if(current.includes(key))return;
    onUpdateProject&&onUpdateProject({...p,alertasDescartadas:[...current,key]});
  };

  return h('div',null,
    h('div',{style:{display:'flex',gap:8,marginBottom:14,flexWrap:'wrap',alignItems:'center'}},
      h('button',{className:tab==='queue'?'bp':'',onClick:()=>setTab('queue')},'Mi cola'),
      h('button',{className:tab==='inbox'?'bp':'',onClick:()=>setTab('inbox')},'Inbox'),
      h('button',{className:tab==='firmas'?'bp':'',onClick:()=>setTab('firmas')},'Firmas'),
      isAdmin&&tab==='queue'&&h('label',{style:{marginLeft:'auto',display:'flex',gap:6,alignItems:'center',fontSize:11,color:'var(--t2)'}},
        'Ver como:',
        h('select',{value:viewAs,onChange:e=>setViewAs(e.target.value),style:{width:'auto',fontSize:12,padding:'5px 8px'}},
          people.map(p=>h('option',{key:p.id||p.email,value:p.email||p.name},p.name||p.email))
        )
      )
    ),
    readOnly&&tab==='queue'&&h('div',{style:{fontSize:11,color:'var(--t2)',marginBottom:10}},'Vista de otro integrante — solo lectura.'),
    tab==='firmas'?h(FirmasView,{projects,companies,user,onUpdateProject,onNav}):
    tab==='inbox'?h(Inbox,{user,onNav,projects,onSeenChange}):
    h('div',null,
      h(Section,{title:'Vencido / hoy'},h(SignalRows,{items:overdue,onNav,onDismissDate:dismiss,readOnly})),
      h(Section,{title:'Esta semana'},h(SignalRows,{items:week,onNav,onDismissDate:dismiss,readOnly})),
      h(Section,{title:'Después'},h(SignalRows,{items:later,onNav,onDismissDate:dismiss,readOnly})),
      isAdmin&&h(Section,{title:'Por decidir'},h(SignalRows,{items:targetDecisions,onNav,readOnly}))
    )
  );
}

export function Commercial2027({ projects, vehicles, onNav, onUpdate, user }) {
  return h('div',null,
    h('div',{className:'card',style:{marginBottom:14,padding:'12px 14px',fontSize:12,color:'var(--t2)'}},
      'La base actual no contiene un campo fiable único para separar oportunidad, licitación y cotización. Se muestra la lista completa sin inventar clasificación.'
    ),
    h(ProjectsList,{projects,vehicles,onNav,onUpdate,user})
  );
}

export function Inventory2027({ vehicles, projects, onNav }) {
  const byId=new Map((projects||[]).map(p=>[p.id,p]));
  return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,marginBottom:14}},
      h('div',null,h('h2',{style:{margin:'0 0 4px'}},'Inventario'),h('div',{style:{fontSize:12,color:'var(--t2)'}},'Vista de solo lectura sobre vehículos ya presentes en LicitaPro.')),
      h('div',{style:{fontSize:12,color:'var(--t2)'}},String((vehicles||[]).length)+' activos')
    ),
    !(vehicles||[]).length?h('div',{className:'card',style:{padding:20,color:'var(--t2)'}},'No hay activos para el filtro seleccionado.'):
    h('div',{className:'card'},h('div',{className:'tbl-scroll',style:{overflowX:'auto'}},h('table',{style:{fontSize:13}},
      h('thead',null,h('tr',null,['VIN','MARCA / MODELO','AÑO','ESTATUS','PROYECTO'].map(x=>h('td',{key:x,style:{padding:'8px 6px',fontSize:11,color:'var(--t2)'}},x)))),
      h('tbody',null,(vehicles||[]).map(v=>{const p=byId.get(v.projectId);return h('tr',{key:v.id,style:{borderTop:'.5px solid var(--b3)'}},
        h('td',{style:{padding:'10px 6px',fontFamily:'monospace',fontSize:11}},v.vin||'—'),
        h('td',{style:{padding:'10px 6px',fontWeight:500}},[v.marca,v.modelo,v.version].filter(Boolean).join(' ')||'—'),
        h('td',{style:{padding:'10px 6px'}},v.ano||'—'),h('td',{style:{padding:'10px 6px'}},v.statusEntrega||v.status||'—'),
        h('td',{style:{padding:'10px 6px'}},p?h('button',{onClick:()=>onNav('project_detail',p.id),style:{fontSize:12,padding:'4px 8px'}},p.name||p.folioProyecto||p.id):'Proyecto no clasificado')
      );}))
    )))
  );
}
