// LP-2027-DEV-004 — navegación visual de siete secciones.
import { h } from '../lib/core.js';
import { getAllowedProjectSections2027 } from '../lib/project_sections2027.js';

export function ProjectSectionNav2027({user,active,onSelect}){
 const sections=getAllowedProjectSections2027(user);
 return h('div',{style:{display:'flex',gap:5,overflowX:'auto',marginBottom:16,borderBottom:'1px solid var(--b1)',paddingBottom:2,WebkitOverflowScrolling:'touch'}},
  sections.map(s=>h('button',{key:s.id,className:'tab'+(active===s.id?' active':''),onClick:()=>onSelect(s.id),style:{flexShrink:0,whiteSpace:'nowrap'}},s.label))
 );
}

export function DeliveryGroups2027({vehicles=[],onOpen}){
 const statuses=['En agencia/planta','En armadora','Entregada','Cobrada'];
 const groups=statuses.map(status=>({status,rows:vehicles.filter(v=>v.statusEntrega===status)}));
 const withActa=vehicles.filter(v=>v.actaEntrega?.fechaEntrega).length;
 return h('div',{className:'card',style:{marginBottom:12}},
  h('div',{style:{fontSize:13,fontWeight:700,marginBottom:4}},'Entregas · agrupación sobre VehiclesTab'),
  h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:9}},withActa+' con acta de entrega · '+vehicles.length+' vehículos registrados'),
  h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:6}},
   groups.map(g=>h('div',{key:g.status,style:{border:'1px solid var(--b2)',borderRadius:'var(--r)',padding:8}},
    h('div',{style:{fontSize:10,fontWeight:700}},g.status+' · '+g.rows.length),
    g.rows.slice(0,3).map(v=>h('button',{key:v.id,onClick:()=>onOpen?.(v.id),style:{display:'block',width:'100%',textAlign:'left',fontSize:9.5,minHeight:34,marginTop:4,padding:'4px 6px'}},v.vin||[v.marca,v.modelo].filter(Boolean).join(' ')||v.id))
   ))
  )
 );
}
