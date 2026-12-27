import {h,useState} from '../lib/core.js';
import {buildInventory2027} from '../lib/inventory2027.js';
import {inventoryFixtureData2027} from '../demo/fixtures_inventory2027.js';
import VehicleCard2027 from './VehicleCard2027.js';
import {
 loadInventoryPreview2027,saveInventoryPreview2027,activeCommitmentForVehicle2027,effectiveProjectId2027,
 eligibleProjectsForVehicle2027,projectLabel2027,projectSociety2027,
 reserveVehiclePreview2027,assignVehiclePreview2027,moveVehiclePreview2027,mergeDemoReceiptVehicles2027
} from '../lib/inventory_preview_store2027.js';

const btn={minHeight:44,padding:'8px 12px'};
const canWrite=u=>u?.role==='admin';
function costSafe(row,user){if(canWrite(user))return row;const x={...row};for(const k of ['cost','costo','precioUnitario','precioTotal','iva','facturaAgencia','facturaEquipo','facturaIntermedia','facturaGobierno'])delete x[k];return x;}

function ProjectPicker({vehicle,projects,state,kind,onCancel,onConfirm}){
 const eligible=eligibleProjectsForVehicle2027(projects,vehicle,state);
 const active=activeCommitmentForVehicle2027(state,vehicle);
 const currentId=effectiveProjectId2027(state,vehicle);
 const current=projects.find(p=>p.id===currentId);
 const [projectId,setProjectId]=useState(active?.kind==='reserva'&&kind==='assign'?active.projectId:(eligible[0]?.id||''));
 const target=eligible.find(p=>p.id===projectId);
 const op=kind==='reserve'?'Reserva':active?.kind==='reserva'?'Conversión de reserva':currentId?'Reasignación':'Asignación inicial';
 const blocked=kind==='assign'&&currentId&&currentId!==projectId;
 return h('div',{className:'card',style:{marginBottom:12,border:'1px solid var(--b2)'}},
   h('div',{style:{fontSize:14,fontWeight:700,marginBottom:8}},op),
   h('div',{style:{fontSize:11,color:'var(--t2)',marginBottom:8}},
     'Proyecto actual: ',current?projectLabel2027(current):'Sin proyecto asociado',
     active&&h('div',{style:{marginTop:4}},'Compromiso activo: '+active.kind+' · '+(projects.find(p=>p.id===active.projectId)?projectLabel2027(projects.find(p=>p.id===active.projectId)):active.projectId))
   ),
   h('label',{style:{fontSize:11,fontWeight:600}},'Proyecto destino'),
   h('select',{value:projectId,onChange:e=>setProjectId(e.target.value),style:{minHeight:44,margin:'5px 0 8px'}},
     eligible.map(p=>h('option',{key:p.id,value:p.id},projectLabel2027(p)))
   ),
   target&&h('div',{style:{fontSize:11,padding:'8px 10px',background:'var(--bg2)',borderRadius:'var(--r)',marginBottom:8}},
     h('strong',null,target.name||target.id),
     h('div',null,'Cliente: '+(target.dependencia||target.clienteNombre||'No capturado')),
     h('div',null,'Sociedad: '+(projectSociety2027(target)||'No capturada'))
   ),
   blocked&&h('div',{style:{fontSize:11,color:'var(--red)',marginBottom:8}},'Reasignación directa no permitida. Requiere la autorización correspondiente.'),
   !eligible.length&&h('div',{style:{fontSize:11,color:'var(--amber)',marginBottom:8}},'No hay proyectos elegibles y accesibles para esta operación.'),
   h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},
     h('button',{style:btn,onClick:onCancel},'Cancelar'),
     h('button',{className:'bp',style:btn,disabled:!target||blocked,onClick:()=>onConfirm(target)},'Confirmar '+op.toLowerCase())
   )
 );
}

export default function InventoryCenter2027({vehicles=[],projects=[],allProjects=projects,user,scope='Global',mode='existencias'}){
 const fixture=inventoryFixtureData2027();
 const initial=loadInventoryPreview2027();
 const [movements,setMovements]=useState(()=>initial.movements);
 const [reservations,setReservations]=useState(()=>initial.reservations);
 const [selected,setSelected]=useState(null);
 const [picker,setPicker]=useState(null);
 const [query,setQuery]=useState('');
 const [sociedad,setSociedad]=useState(scope==='Global'?'':scope);
 const [availability,setAvailability]=useState('');
 const [message,setMessage]=useState('');
 const state={movements,reservations};
 const sync=next=>{setMovements(next.movements);setReservations(next.reservations);return next;};
 const projectById=new Map(allProjects.map(p=>[p.id,p]));
 const societyOf=v=>projectSociety2027(projectById.get(effectiveProjectId2027(state,v)))||v.sociedadRecepcion||'Sin clasificar';
 const visibleVehicles=mergeDemoReceiptVehicles2027(vehicles).filter(v=>!sociedad||societyOf(v)===sociedad);
 const inv=buildInventory2027({vehicles:visibleVehicles.map(v=>costSafe(v,user)),stockItems:fixture.stockItems.map(x=>costSafe(x,user)),movements,reservations,projects});
 const filtered=inv.vehicles.filter(v=>(!sociedad||societyOf(v)===sociedad)&&(!availability||v.availability===availability)&&(!query||[v.vin,v.marca,v.modelo,v.project,v.location].join(' ').toLowerCase().includes(query.toLowerCase())));
 const stock=inv.stockItems.filter(x=>(!sociedad||x.sociedad===sociedad)&&(!query||[x.catalogId,x.description].join(' ').toLowerCase().includes(query.toLowerCase())));
 const execute=(kind,v,target)=>{
   try{
     const next=kind==='reserve'?reserveVehiclePreview2027(state,v,target,user):assignVehiclePreview2027(state,v,target,user);
     sync(next);setPicker(null);
     setMessage(kind==='reserve'?'Reserva registrada en Preview.':'Asignación registrada en Preview. Historial conservado.');
   }catch(e){setMessage(e.message||String(e));}
 };
 const move=v=>{try{sync(moveVehiclePreview2027(state,v,'Taller',user,societyOf(v)));setMessage('Movimiento físico ficticio registrado.');}catch(e){setMessage(e.message||String(e));}};

 if(selected&&inv.vehicles.some(v=>v.id===selected)){
  const selectedUnit=inv.vehicles.find(x=>x.id===selected);
  const v={...selectedUnit,ubicacion:selectedUnit.location};
  const currentId=effectiveProjectId2027(state,v);
  const currentProject=projectById.get(currentId);
  return h('div',null,
   h('button',{onClick:()=>{setSelected(null);setPicker(null);},style:btn},'← Existencias'),
   message&&h('div',{className:'card',style:{padding:10,margin:'10px 0',fontSize:12}},message),
   picker&&h(ProjectPicker,{vehicle:v,projects,state,kind:picker,onCancel:()=>setPicker(null),onConfirm:t=>execute(picker,v,t)}),
   h(VehicleCard2027,{
     vehicle:costSafe(v,user),user,
     movements:movements.filter(m=>m.vehicleId===v.id||m.vin===v.vin),
     reservations:reservations.filter(r=>r.vehicleId===v.id||r.vin===v.vin),
     project:currentProject,projects,
     onReserve:()=>setPicker('reserve'),onAssign:()=>setPicker('assign'),onMove:()=>move(v)
   })
  );
 }
 if(mode==='movimientos'){
  return h('div',null,
   h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}},['','fisico','comercial','propiedad'].map(k=>h('button',{key:k,style:btn,onClick:()=>setQuery(k)},k||'Todos'))),
   h('div',{className:'card'},movements.filter(m=>(!sociedad||(m.sociedad||'Sin clasificar')===sociedad)&&(!query||m.kind===query)).map(m=>{
    const p=projectById.get(m.projectId);
    return h('div',{key:m.id,style:{padding:'10px 6px',borderBottom:'1px solid var(--b2)',fontSize:12}},
      h('strong',null,m.kind),' · ',m.vin||m.stockItemId||m.vehicleId,' · ',m.originRef||'—',' → ',p?projectLabel2027(p):(m.destinationRef||'—'),
      m.operation&&h('div',{style:{fontSize:10,color:'var(--t2)',marginTop:3}},'Operación: '+m.operation),
      m.requiresIntercompany&&h('div',{style:{fontSize:10,fontWeight:700,marginTop:3}},'Requiere operación intercompañía formal')
    );
   }))
  );
 }
 return h('div',null,
  message&&h('div',{className:'card',style:{padding:10,marginBottom:10,fontSize:12}},message),
  h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}},
   h('input',{value:query,onChange:e=>setQuery(e.target.value),placeholder:'Buscar VIN, proyecto, ubicación…',style:{minHeight:44,flex:'1 1 220px'}}),
   scope==='Global'&&h('select',{'aria-label':'Sociedad de inventario',value:sociedad,onChange:e=>setSociedad(e.target.value),style:{minHeight:44,width:'auto'}},h('option',{value:''},'Todas las sociedades'),h('option',{value:'BROKING'},'BROKING'),h('option',{value:'SATHRI'},'SATHRI')),
   h('select',{'aria-label':'Disponibilidad',value:availability,onChange:e=>setAvailability(e.target.value),style:{minHeight:44,width:'auto'}},['','disponible','reservado','asignado'].map(x=>h('option',{key:x,value:x},x||'Toda disponibilidad')))
  ),
  h('div',{style:{fontSize:11,fontWeight:700,margin:'12px 0 6px'}},'Vehículos · '+filtered.length),
  h('div',{className:'card'},h('div',{className:'tbl-scroll',style:{overflowX:'auto'}},h('table',{style:{fontSize:12}},
   h('thead',null,h('tr',null,['VIN','UNIDAD','UBICACIÓN','DISPONIBILIDAD','PROYECTO','TRAZA',''].map(x=>h('td',{key:x,style:{padding:'8px 6px',fontSize:10,color:'var(--t2)'}},x)))),
   h('tbody',null,filtered.map(v=>{
    const p=projectById.get(effectiveProjectId2027(state,v));
    const active=activeCommitmentForVehicle2027(state,v);
    const displayAvailability=p?'asignado':active?.kind==='reserva'?'reservado':v.availability;
    return h('tr',{key:v.id,style:{borderTop:'1px solid var(--b2)'}},
     h('td',{style:{padding:8,fontFamily:'monospace'}},v.vin||'—'),h('td',{style:{padding:8}},[v.marca,v.modelo].filter(Boolean).join(' ')||'—'),
     h('td',{style:{padding:8}},v.location),h('td',{style:{padding:8}},displayAvailability),
     h('td',{style:{padding:8}},p?projectLabel2027(p):'Sin proyecto'),
     h('td',{style:{padding:8}},active?(active.kind+' · '+active.status):v.assignmentTrace),
     h('td',{style:{padding:8}},h('button',{style:btn,onClick:()=>setSelected(v.id)},'Abrir'))
    );
   }))
  ))),
  h('div',{style:{fontSize:11,fontWeight:700,margin:'14px 0 6px'}},'Artículos por cantidad · '+stock.length),
  h('div',{className:'card'},stock.map(x=>h('div',{key:x.id,className:'stock-item',style:{display:'grid',gridTemplateColumns:'minmax(160px,1fr) repeat(4,auto)',gap:10,padding:10,borderBottom:'1px solid var(--b2)',fontSize:12}},
   h('div',null,h('strong',null,x.description),h('div',{style:{fontSize:10,color:'var(--t3)'}},x.catalogId+' · '+x.sociedad)),
   h('div',null,'Exist. ',x.onHand),h('div',null,'Reserv. ',x.reserved),h('div',null,'Asign. ',x.assigned),h('div',null,'Disp. ',x.available)
  )))
 );
}
