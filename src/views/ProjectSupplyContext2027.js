import {h,useState} from '../lib/core.js';
import {RUNTIME} from '../lib/runtime.js';
import {stage1SurfaceState2027,STAGE1_LATER_MESSAGE} from '../lib/release_stage1_2027.js';
import {getProjectSupplyState,SUPPLY_DATA_UNAVAILABLE} from '../lib/supply_contracts2027.js';
import {
 loadInventoryPreview2027,activeCommitmentForVehicle2027,effectiveProjectId2027,
 assignVehiclePreview2027,projectLabel2027,projectSociety2027
} from '../lib/inventory_preview_store2027.js';

const val=x=>x?.value===undefined?SUPPLY_DATA_UNAVAILABLE:x.value;
export default function ProjectSupplyContext2027({project,vehicles=[],user}){
 const demo=project?.__pkg02Supply||{};
 const state=getProjectSupplyState(project,{needs:demo.needs,purchases:demo.purchases,receipts:demo.receipts,assignments:demo.assignments,deliveries:demo.deliveries});
 const rows=Object.entries(state).flatMap(([category,items])=>items.map(x=>({category,...x})));
 const linkedReceipts=Array.isArray(demo.receipts)&&demo.receipts.some(r=>r.originKind)?demo.receipts:[];
 const [inventoryState,setInventoryState]=useState(()=>loadInventoryPreview2027());
 const [vehicleId,setVehicleId]=useState('');
 const [confirming,setConfirming]=useState(false);
 const [message,setMessage]=useState('');
 const society=projectSociety2027(project);
 const available=(vehicles||[]).filter(v=>{
   const active=activeCommitmentForVehicle2027(inventoryState,v);
   const associated=effectiveProjectId2027(inventoryState,v);
   return !active&&!associated;
 });
 const selected=available.find(v=>v.id===vehicleId);
 const productionDeferred=stage1SurfaceState2027('supply_new',RUNTIME).deferred;
 if(productionDeferred){
   return h('div',{className:'card',style:{marginBottom:12}},
     h('div',{style:{fontSize:13,fontWeight:700}},'Abastecimiento · '+STAGE1_LATER_MESSAGE),
     h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:4}},'La herramienta legacy de OC permanece disponible; la nueva capa de recepciones, reservas y asignaciones se activa en Etapa 2.')
   );
 }
 const assign=()=>{
   try{
     const next=assignVehiclePreview2027(inventoryState,selected,project,user);
     setInventoryState(next);setVehicleId('');setConfirming(false);
     setMessage('Vehículo asignado en Preview. La misma asignación queda visible en Inventario y abastecimiento.');
   }catch(e){setMessage(e.message||String(e));setConfirming(false);}
 };
 return h('div',null,
  h('div',{className:'card',style:{marginBottom:12}},
   h('div',{style:{fontSize:13,fontWeight:700}},'Abastecimiento · nueva capa'),
   h('div',{style:{fontSize:10,color:'var(--t3)',margin:'3px 0 8px'}},'La herramienta actual de OC permanece debajo sin cambios. Cruces solo por identificador exacto.'),
   rows.length?rows.map((r,i)=>h('div',{key:r.category+':'+i,style:{display:'grid',gridTemplateColumns:'minmax(150px,1.15fr) repeat(6,minmax(65px,.55fr))',gap:6,fontSize:10,padding:'7px 0',borderTop:'1px solid var(--b2)'}},
     h('span',null,
       h('strong',null,r.category),
       h('div',{style:{fontSize:9,color:'var(--t3)',marginTop:2}},r.identity||SUPPLY_DATA_UNAVAILABLE),
       r.category==='servicios'&&h('div',{style:{fontSize:9,fontWeight:700,marginTop:2}},'No genera existencias físicas')
     ),
     h('span',null,'Of. '+val(r.offered)),h('span',null,'Cont. '+val(r.contracted)),h('span',null,'Comp. '+val(r.purchased)),h('span',null,'Rec. '+val(r.received)),h('span',null,'Asig. '+val(r.assigned)),h('span',null,'Pend. '+val(r.pending))
   )):h('div',{style:{fontSize:11,color:'var(--t3)'}},'Necesidades: Dato no disponible'),
   linkedReceipts.length>0&&h('div',{style:{marginTop:8,fontSize:10}},'Recepciones del proyecto: '+linkedReceipts.length)
  ),
  h('div',{className:'card',style:{marginBottom:12}},
   h('div',{style:{fontSize:13,fontWeight:700}},'Vehículos disponibles'),
   h('div',{style:{fontSize:10,color:'var(--t3)',margin:'3px 0 8px'}},'Proyecto destino: '+projectLabel2027(project)+' · Solo unidades sin asociación ni compromiso activo.'),
   message&&h('div',{style:{fontSize:11,marginBottom:8}},message),
   user?.role!=='admin'
    ? h('div',{style:{fontSize:11,color:'var(--t3)'}},'Consulta disponible. La asignación mantiene los permisos actuales.')
    : h('div',null,
       h('select',{value:vehicleId,onChange:e=>{setVehicleId(e.target.value);setConfirming(false);},style:{minHeight:44,marginBottom:8}},
         h('option',{value:''},'Seleccionar vehículo disponible…'),
         available.map(v=>h('option',{key:v.id,value:v.id},[v.vin||v.id,v.marca,v.modelo,v.ubicacion].filter(Boolean).join(' · ')))
       ),
       selected&&h('div',{style:{fontSize:11,padding:'8px 10px',background:'var(--bg2)',borderRadius:'var(--r)',marginBottom:8}},
         h('strong',null,selected.vin||selected.id),' · ',[selected.marca,selected.modelo,selected.version].filter(Boolean).join(' '),
         h('div',{style:{marginTop:3}},'Se asignará a: '+projectLabel2027(project))
       ),
       selected&&!confirming&&h('button',{className:'bp',style:{minHeight:44},onClick:()=>setConfirming(true)},'Asignar a este proyecto'),
       selected&&confirming&&h('div',{style:{border:'1px solid var(--b2)',borderRadius:'var(--r)',padding:10}},
         h('div',{style:{fontSize:11,fontWeight:700,marginBottom:8}},'Confirmar asignación inicial'),
         h('div',{style:{fontSize:11,marginBottom:8}},'Esta acción crea una asignación y movimiento comercial en el Preview. No modifica producción.'),
         h('div',{style:{display:'flex',gap:8}},h('button',{style:{minHeight:44},onClick:()=>setConfirming(false)},'Cancelar'),h('button',{className:'bp',style:{minHeight:44},onClick:assign},'Confirmar asignación'))
       ),
       !available.length&&h('div',{style:{fontSize:11,color:'var(--t3)'}},'No hay vehículos disponibles.')
     )
  )
 );
}
