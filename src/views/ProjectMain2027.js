// LP-2027-DEV-004 — Main Page básica, solo lectura.
import { h } from '../lib/core.js';
import { buildProjectOverviewBasic2027 } from '../lib/project_overview2027.js';

function Fact({label,item}){
 return h('div',{className:'card',style:{padding:12,minWidth:0}},
  h('div',{style:{fontSize:9.5,color:'var(--t3)',marginBottom:4}},label),
  h('div',{style:{fontSize:12,fontWeight:600,lineHeight:1.45,wordBreak:'break-word'}},String(item.value)),
  h('div',{style:{fontSize:9,color:'var(--t3)',marginTop:5}},'Fuente: '+item.source)
 );
}

export default function ProjectMain2027({project,onSection,user}){
 const o=buildProjectOverviewBasic2027(project);
 return h('div',{style:{marginBottom:16}},
  h('div',{className:'card',style:{marginBottom:12}},
   h('div',{style:{display:'flex',justifyContent:'space-between',gap:10,alignItems:'flex-start',flexWrap:'wrap'}},
    h('div',{style:{minWidth:0}},
     h('div',{style:{fontSize:17,fontWeight:700}},project.name||'Proyecto'),
     h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:4}},o.society.value+' · '+o.contractual.status.value)
    ),
    h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},
     h('button',{onClick:()=>onSection('comercial'),style:{minHeight:42}},user?.role==='admin'?'Ver cotización':'Cotización operativa'),
     h('button',{onClick:()=>onSection('ejecucion'),style:{minHeight:42}},'Vehículos'),
     h('button',{onClick:()=>onSection('expediente'),style:{minHeight:42}},'Documentos'),
     h('button',{onClick:()=>onSection('abastecimiento'),style:{minHeight:42}},'OC')
    )
   )
  ),
  h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:10}},
   h(Fact,{label:'Sociedad responsable',item:o.society}),
   h(Fact,{label:'Cliente',item:o.client}),
   h(Fact,{label:'Objeto',item:o.object}),
   h(Fact,{label:'Responsable operativo',item:o.responsible}),
   h(Fact,{label:'Situación contractual',item:o.contractual.status}),
   h(Fact,{label:'Fecha contrato',item:o.contractual.contractDate}),
   h(Fact,{label:'Último cambio de estatus',item:o.contractual.lastChange})
  )
 );
}
