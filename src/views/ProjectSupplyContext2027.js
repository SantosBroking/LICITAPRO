import {h} from '../lib/core.js';
import {getProjectSupplyState,SUPPLY_DATA_UNAVAILABLE} from '../lib/supply_contracts2027.js';

const val=x=>x?.value===undefined?SUPPLY_DATA_UNAVAILABLE:x.value;
export default function ProjectSupplyContext2027({project}){
 const demo=project?.__pkg02Supply||{};
 const state=getProjectSupplyState(project,{needs:demo.needs,purchases:demo.purchases,receipts:demo.receipts,assignments:demo.assignments,deliveries:demo.deliveries});
 const rows=Object.entries(state).flatMap(([category,items])=>items.map(x=>({category,...x})));
 const linkedReceipts=Array.isArray(demo.receipts)&&demo.receipts.some(r=>r.originKind)?demo.receipts:[];
 return h('div',{className:'card',style:{marginBottom:12}},
   h('div',{style:{fontSize:13,fontWeight:700}},'Abastecimiento · nueva capa'),
   h('div',{style:{fontSize:10,color:'var(--t3)',margin:'3px 0 8px'}},'La herramienta actual de OC permanece debajo sin cambios. Cruces solo por identificador exacto.'),
   rows.length?rows.map((r,i)=>h('div',{key:r.category+':'+i,style:{display:'grid',gridTemplateColumns:'minmax(100px,.9fr) repeat(6,minmax(65px,.55fr))',gap:6,fontSize:10,padding:'7px 0',borderTop:'1px solid var(--b2)'}},
     h('span',null,r.category),h('span',null,'Of. '+val(r.offered)),h('span',null,'Cont. '+val(r.contracted)),h('span',null,'Comp. '+val(r.purchased)),h('span',null,'Rec. '+val(r.received)),h('span',null,'Asig. '+val(r.assigned)),h('span',null,'Pend. '+val(r.pending))
   )):h('div',{style:{fontSize:11,color:'var(--t3)'}},'Necesidades: Dato no disponible'),
   linkedReceipts.length>0&&h('div',{style:{marginTop:8,fontSize:10}},'Recepciones del proyecto: '+linkedReceipts.length)
 );
}
