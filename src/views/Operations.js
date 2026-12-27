import {h,useState,useMemo} from '../lib/core.js';
import {operationsModel,financeSummary,projectRow,matches,money,dueLabel} from '../lib/operations.js';
import {filterSignalsBySociety} from '../lib/attention2027.js';
import {businessDate,formatBusinessDate} from '../lib/business_dates.js';
import {KPI_DEFINITIONS} from '../lib/dashboard_metrics.js';
import Icon from '../ui/Icon.js';

const icon=(name,size)=>h(Icon,{name,size});
const labels={all:'Prioridades',mine:'A mi cargo',agenda:'Agenda',blocked:'Bloqueos',decisions:'Mis decisiones',
 portfolio:'Cartera',pipeline:'Oportunidades',won:'Adjudicados',execution:'En ejecución',deliveries:'Entregas',buy:'Compras',docs:'Documentos',waiting:'Autorizaciones',week:'Próximos 7 días'};
const filters=['all','mine','agenda','portfolio','buy','docs','waiting'];
const rank=row=>row.kind==='stalled'||row.days<0?'critical':row.kind==='decision'?'decision':row.severity;
function Item({row,onOpen}){
 const dated=!!row.kind;
 return h('button',{className:'op-row',onClick:()=>onOpen(row)},
  h('span',{className:'op-main'},
   h('strong',null,row.title),h('small',null,row.detail)),
  h('span',{className:'op-owner'},row.owner||'Sin asignar',h('small',null,row.society||'Sin clasificar')),
  h('span',{className:'op-end'},h('span',{className:'op-tag '+rank(row)},row.label),
   dated&&h('small',{className:row.days<0?'late':''},dueLabel(row))),
  icon('arrow',14));
}
function Summary({model,show,user,finances}){
 const m=model.metrics;
 const parts=[['pipeline','Oportunidades',m.competingProjects.length],['won','Adjudicados',m.groups.ganadas.length],['execution','En ejecución',m.groups.ejecucion.length]];
 return h('aside',{className:'op-aside'},
  h('section',{className:'op-box'},
   h('h2',null,'Cartera activa',h('span',{className:'op-count'},m.activeProjects.length)),
   h('div',{className:'op-track','aria-hidden':true},parts.map(([key,,n])=>h('i',{key,className:key,style:{flex:n}}))),
   parts.map(([key,label,n])=>h('button',{key,className:'op-line',onClick:()=>show(key)},
    h('i',{className:key}),label,h('b',null,n),icon('arrow',14))),
   h('div',{className:'op-bottom',title:KPI_DEFINITIONS.conversion},
    h('span',null,'Conversión',h('small',null,m.wonProjects.length+' ganados de '+m.decidedCount+' resueltos')),
    h('strong',null,m.decidedCount?m.conversionRate+' %':'—'))),
  finances.length>0&&h('section',{className:'op-box'},
   h('h2',null,'Finanzas',h('small',null,'MXN')),
   finances.map(f=>h('button',{key:f.key,className:'op-fin',onClick:()=>show(f.key)},
    h('span',null,f.title,h('b',null,f.total===null?'Sin dato':money.format(f.total))),
    h('small',null,f.detail+' · '+f.count+'/'+f.items.length+' proyectos'))),
   h('p',null,'Suma de proyectos con datos, sin eliminar operaciones entre empresas. La proyección usa el porcentaje de IVA de cada cotización (50 % por defecto).')),
  h('section',{className:'op-box'},
   h('h2',null,'Operación'),
   h('button',{className:'op-line',onClick:()=>show('deliveries')},'Vehículos sin acta',h('b',null,model.deliveries.reduce((s,r)=>s+r.pending,0)),icon('arrow',14)),
   h('button',{className:'op-line',onClick:()=>show('buy')},'Compras por revisar',h('b',null,model.rows.filter(r=>r.kind==='purchase').length),icon('arrow',14)),
   h('button',{className:'op-line',onClick:()=>show('docs')},'Alertas documentales',h('b',null,model.rows.filter(r=>['doc_health','company_doc'].includes(r.kind)).length),icon('arrow',14)))
 );
}
export default function Operations({projects,vehicles,attention,inboxItems,inboxReady,inboxError,onRefresh,profiles,user,lens,controls,societyFilter,onNav,onOpen}){
 const [tab,setTab]=useState('all'),[query,setQuery]=useState(''),[limit,setLimit]=useState(10);
 const today=businessDate();
 const model=useMemo(()=>operationsModel({projects,vehicles,inboxItems,profiles,user,lens,
  signals:filterSignalsBySociety(attention?.signals,societyFilter),
  work:filterSignalsBySociety(attention?.work?.items,societyFilter)}),
  [projects,vehicles,inboxItems,profiles,user,lens,attention,societyFilter,today]);
 const {rows,agenda,metrics:m,deliveries}=model;
 const finances=useMemo(()=>financeSummary(m.projects,model.units,user),[model,user]);
 const asProjects=ps=>ps.map(p=>projectRow(p));
 const lists={all:rows,mine:rows.filter(r=>r.mine),decisions:rows.filter(r=>r.kind==='decision'),
  waiting:rows.filter(r=>['decision','authorization'].includes(r.kind)),blocked:rows.filter(r=>r.kind==='stalled'||r.source?.severity==='CRITICO'),
  buy:rows.filter(r=>r.kind==='purchase'),docs:rows.filter(r=>['doc_health','company_doc'].includes(r.kind)),
  agenda,week:agenda.filter(r=>r.days>=0&&r.days<=7),portfolio:asProjects(m.projects),pipeline:asProjects(m.competingProjects),
  won:asProjects(m.groups.ganadas),execution:asProjects(m.groups.ejecucion),deliveries};
 const finance=finances.find(f=>f.key===tab);
 const source=finance?.items||lists[tab]||rows;
 const filtered=query?source.filter(r=>matches(r,query)):source;
 const show=key=>{
  setTab(key);setLimit(10);setQuery('');
  const box=document.getElementById('op-list');
  if(box.getBoundingClientRect().top<0||window.innerWidth<=768)box.scrollIntoView({block:'start'});
 };
 const cards=[['mine','work','A mi cargo','Asuntos personales'],['decisions','check','Mis decisiones','Revisión o firma'],['blocked','risk','Bloqueos','Requieren seguimiento'],['week','calendar','Próximos 7 días','Incluye hoy']];
 const incomplete=!!inboxError||!inboxReady;
 return h('div',{className:'op'},
  h('header',{className:'op-head'},
   h('div',null,h('small',null,(societyFilter==='Global'?'Grupo SATHIA':societyFilter)+'   /   '+formatBusinessDate(today)),h('h1',null,'Centro de operación')),
   h('div',{className:'op-tools'},controls,h('button',{className:'bp op-create',onClick:()=>onNav('project_new')},icon('plus',16),'Nuevo proyecto'))),
  incomplete&&h('div',{role:'status',className:'op-notice'},inboxError?'Bandeja sin actualizar. Los indicadores pueden estar incompletos.':'Actualizando pendientes…',inboxError&&h('button',{onClick:onRefresh},'Reintentar')),
  h('div',{className:'op-strip'},cards.map(([key,name,title,hint])=>h('button',{key,onClick:()=>show(key),'aria-pressed':tab===key,className:'op-stat '+key},
    h('span',null,icon(name,17),title),h('strong',null,incomplete?'—':lists[key].length),h('small',null,hint)))),
  h('div',{className:'op-layout'},
   h('section',{className:'op-box op-list',id:'op-list'},
    h('div',{className:'op-heading'},
     h('h2',null,finance?.title||labels[tab],h('span',{className:'op-count','aria-live':'polite'},filtered.length)),
     h('label',{className:'op-find'},icon('search',16),h('input',{type:'search','aria-label':'Buscar en la lista',placeholder:'Proyecto, folio o responsable',value:query,onChange:e=>{setQuery(e.target.value);setLimit(10);}}))),
    h('div',{className:'op-tabs'},filters.map(k=>h('button',{key:k,onClick:()=>show(k),'aria-pressed':tab===k},labels[k]))),
    finance&&h('p',null,finance.detail+' · '+finance.count+' de '+finance.items.length+' con datos. La suma excluye importes desconocidos.'),
    tab==='pipeline'&&!!finances.length&&h('p',null,'Estimado · '+money.format(m.pipelineAmount)+' MXN. '+KPI_DEFINITIONS.pipeline),
    h('div',{className:'op-columns'},h('span',null,'Asunto y proyecto'),h('span',null,'Responsable'),h('span',null,finance?'Importe':'Estado')),
    filtered.slice(0,limit).map(row=>h(Item,{key:row.key,row,onOpen})),
    !filtered.length&&h('div',{className:'op-empty'},query?'Sin coincidencias en esta lista.':'Sin registros para esta selección.',h('button',{onClick:()=>show(query?tab:'all')},query?'Limpiar búsqueda':'Ver prioridades')),
    filtered.length>limit&&h('button',{className:'op-more',onClick:()=>setLimit(limit+15)},'Mostrar más · '+(filtered.length-limit)+' restantes')),
   h(Summary,{model,show,user,finances}))
 );
}
