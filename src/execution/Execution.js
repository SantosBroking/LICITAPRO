import {h,useState,useEffect} from '../lib/core.js';
import {enabled,useBook,request,download} from './api.js';
import {date,btn,lines,actions,info,Editor} from './controls.js';
import {portfolio,newPlan,offer,capacity,sourcing} from './planning.js';
import {inventory,delivery,dossier,collection} from './fulfillment.js';
import {names,queue,history,treasury} from './treasury.js';
import {projectSociety} from '../lib/navigation2027.js';

const tabs={Planes:portfolio,Seguimiento:queue,Oferta:offer,Capacidad:capacity,Compras:sourcing,Almacén:inventory,Expediente:dossier,Entrega:delivery,Cobranza:collection,Caja:treasury,Bitácora:history};
const preferred=user=>user.id==='demo-victoria'?'SATHRI':'BROKING';
const validSociety=s=>['BROKING','SATHRI'].includes(s);
export function route(society,plan,tab){
 window.location.hash=['planes',society||'',plan||'',encodeURIComponent(tab||'Planes')].join('/');
}
export function useExecution(){
 const [hash,setHash]=useState(location.hash);
 useEffect(()=>{
  const sync=()=>{setHash(location.hash);window.scrollTo(0,0);document.querySelector('.main-content')?.scrollTo(0,0);};
  window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync);
 },[]);
 return [enabled&&/^#planes(\/|$)/.test(hash)?hash:'',()=>{if(enabled&&location.hash.startsWith('#planes')){window.history.replaceState(null,'',location.pathname+location.search);setHash('');}}];
}
export function Execution({hash,user,projects,onNav}){
 const [,scope,id,key]=hash.split('/');
 const society=validSociety(scope)?scope:preferred(user);
 return h(Book,{key:user.id+society,user,society,id,tab:Object.keys(tabs).find(t=>encodeURIComponent(t)===key),projects,onNav});
}
function Book({user,society,id,tab,projects,onNav}){
 const {data:d,setData,reload,error}=useBook(user.id,society);
 const [spec,setSpec]=useState(null),[notice,setNotice]=useState('');
 const source=id?.startsWith('from-')&&projects.find(x=>'from-'+x.id===id&&projectSociety(x)===society);

 useEffect(()=>{setSpec(null);setNotice('');},[id,tab]);
 useEffect(()=>{
  if(!source||!d?.actor.finance_write)return;
  const plan=d.plans.find(p=>p.source?.id===source.id);
  if(plan)route(society,plan.id,'Seguimiento');
  else newPlan({data:d,edit},source);
 },[id,d?.actor.subject]);
 const pick=h('select',{'aria-label':'Sociedad del plan',value:society,onChange:e=>route(e.target.value)},['BROKING','SATHRI'].map(s=>h('option',{key:s},s)));
 const title=actions(h('h2',null,'Planes de ejecución'),pick,btn('Actualizar',reload));
 if(!d)return h('section',{className:'ex'},title,info(error||'Consultando el registro de operaciones…',!!error));
 const p=d.plans.find(p=>p.id===id);
 const choices=(p?['Seguimiento','Oferta','Capacidad','Compras','Almacén','Expediente','Entrega','Cobranza','Caja','Bitácora']:['Planes','Seguimiento','Capacidad','Almacén','Expediente','Caja','Bitácora'])
  .filter(t=>d.actor.finance_read||!['Caja','Oferta','Cobranza','Compras','Bitácora'].includes(t));
 const current=choices.includes(tab)?tab:choices[0];
 const edit=(action,title,fields,options={})=>setSpec({action,title,fields,plan:p?.id||null,id:crypto.randomUUID(),...options});
 const save=async(s,input,pdf)=>{
  const data=await request(user.id,{id:s.id,revision:d.revision,society,plan:s.plan,action:s.action,input,pdf});
  setData(data);setSpec(null);setNotice(names[s.action]+' · revisión '+data.revision);
  if(s.action==='create')route(society,s.id,'Oferta');
  if(s.action==='award')route(society,p.id,'Seguimiento');
  document.querySelector('.main-content')?.scrollTo(0,0);window.scrollTo(0,0);
 };
 const c={p,data:d,projects,person:id=>d.people.find(x=>x.id===id)?.name||'Sin responsable disponible',go:(id,t)=>route(society,id,t),edit,
  download:(file,label='Descargar PDF')=>btn(label,async()=>{try{await download(user.id,society,file);}catch(e){setNotice(e.message);}})};
 return h('section',{className:'ex'},title,
  h('small',null,'Base aislada · '+d.actor.label+' · Revisión '+d.revision+' · '+date(d.today)),
  actions(h('select',{'aria-label':'Seleccionar plan',value:p?.id||'',onChange:e=>route(society,e.target.value,e.target.value?'Seguimiento':'Planes')},
   h('option',{value:''},'Todos los planes de '+society),d.plans.map(q=>h('option',{key:q.id,value:q.id},q.ref+' · '+q.name))),
   p&&btn('Todos los planes',()=>route(society)),
   p?.source&&projects.some(x=>x.id===p.source.id)&&btn('Abrir proyecto de origen',()=>onNav('project_detail',p.source.id,'resumen')),
   d.actor.finance_write&&p&&btn('Nuevo plan',()=>newPlan(c))),
  p&&h('div',{className:'ex-summary'},lines(p.name,p.client+' · '+p.item),lines(p.qty+' unidades',p.awarded?p.delivered+' entregadas · '+p.waiting+' sin OC':'Propuesta sin adjudicar'),
   lines(date(p.due),'Entrega prevista · '+c.person(p.owner))),
  h('nav',{'aria-label':'Procesos del plan'},choices.map(t=>h('button',{type:'button',key:t,'aria-pressed':current===t,onClick:()=>route(society,p?.id,t)},t))),
  notice&&h('div',{className:'ex-notice',role:'status'},notice),
  h('div',{key:current+(p?.id||'')},tabs[current](c)),
  spec&&h(Editor,{spec,close:()=>{setSpec(null);if(source)route(society);},save}));
}

// Inline link to the same authoritative book from existing work, project and inventory views.
export function Linked({user,project,scope,kind,onOpen}){
 const society=project?projectSociety(project):scope;
 const list=validSociety(society)?[society]:project||scope==='Sin clasificar'?[]:['BROKING','SATHRI'];
 return h('div',{className:'ex-linked'},list.map(s=>h(LinkRow,{key:s+user.id,profile:user.id,society:s,project,kind,onOpen})));
}
function LinkRow({profile,society,project,kind,onOpen}){
 const {data:d,error}=useBook(profile,society);
 if(error)return error.includes('Sin acceso')?null:info(error,true);
 if(!d)return null;
 const p=project&&d.plans.find(x=>x.source?.id===project.id);
 const item=kind==='inventory'?'Almacén':'Seguimiento';
 const own=d.tasks.filter(t=>t.owner===profile);
 const text=p?p.ref+' · '+p.received+' recibidas · '+p.delivered+' entregadas':project?'Preparar lote desde el proyecto':
  item==='Almacén'?d.plans.reduce((n,x)=>n+x.received-x.delivered,0)+' en almacén':own.length+' tareas a tu cargo';
 if(project&&!p&&!d.actor.finance_write)return null;
 return btn('Planes · '+society+' · '+text,()=>route(society,p?.id||(project?'from-'+project.id:''),project&&!p?'Planes':item));
}
