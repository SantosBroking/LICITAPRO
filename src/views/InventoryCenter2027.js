import {h,useState} from '../lib/core.js';
import {buildInventory2027,vehicleDimensions2027} from '../lib/inventory2027.js';
import {inventoryFixtureData2027} from '../demo/fixtures_inventory2027.js';
import VehicleCard2027 from './VehicleCard2027.js';

const clone=v=>structuredClone(v);
const btn={minHeight:44,padding:'8px 12px'};
function canWrite(user){return user?.role==='admin';}
function costSafe(row,user){if(user?.role==='admin')return row;const x={...row};for(const k of ['cost','costo','precioUnitario','precioTotal','iva','facturaAgencia','facturaEquipo','facturaIntermedia','facturaGobierno'])delete x[k];return x;}

export default function InventoryCenter2027({vehicles=[],projects=[],user,mode='existencias'}){
 const fixture=inventoryFixtureData2027();
 const [movements,setMovements]=useState(()=>fixture.movements.map(clone));
 const [reservations,setReservations]=useState(()=>fixture.reservations.map(clone));
 const [selected,setSelected]=useState(null);
 const [query,setQuery]=useState('');
 const [sociedad,setSociedad]=useState('');
 const [availability,setAvailability]=useState('');
 const [message,setMessage]=useState('');
 const inv=buildInventory2027({vehicles:vehicles.map(v=>costSafe(v,user)),stockItems:fixture.stockItems.map(x=>costSafe(x,user)),movements,reservations,projects});
 const projectById=new Map(projects.map(p=>[p.id,p]));
 const societyOf=v=>projectById.get(v.projectId)?.company||projectById.get(v.projectId)?.empresaLicitante||'BROKING';
 const filtered=inv.vehicles.filter(v=>(!sociedad||societyOf(v)===sociedad)&&(!availability||v.availability===availability)&&(!query||[v.vin,v.marca,v.modelo,v.project,v.location].join(' ').toLowerCase().includes(query.toLowerCase())));
 const stock=inv.stockItems.filter(x=>(!sociedad||x.sociedad===sociedad)&&(!query||[x.catalogId,x.description].join(' ').toLowerCase().includes(query.toLowerCase())));
 const doReserve=v=>{
  if(!canWrite(user))return;
  if(reservations.some(r=>r.status==='activa'&&(r.vehicleId===v.id||(v.vin&&r.vin===v.vin)))){setMessage('Bloqueado: la unidad ya tiene un compromiso activo.');return;}
  setReservations(r=>[...r,{id:'res-ui-'+Date.now(),kind:'reserva',status:'activa',sociedad:societyOf(v),vehicleId:v.id,vin:v.vin||null,projectId:projects[0]?.id||'demo-broking-01',reason:'Reserva Preview'}]);
  setMessage('Reserva ficticia registrada en Preview.');
 };
 const doAssign=v=>{
  if(!canWrite(user))return;
  const existing=reservations.find(r=>r.status==='activa'&&(r.vehicleId===v.id||(v.vin&&r.vin===v.vin)));
  if(existing&&existing.kind==='asignacion'){setMessage('Bloqueado: asignado a '+existing.projectId);return;}
  const target=projects.find(p=>p.company===societyOf(v))||projects[0];if(!target){setMessage('No hay proyecto ficticio disponible.');return;}
  setReservations(r=>[...r.map(x=>existing&&x.id===existing.id?{...x,status:'sustituida'}:x),{id:'asg-ui-'+Date.now(),kind:'asignacion',status:'activa',sociedad:societyOf(v),vehicleId:v.id,vin:v.vin||null,projectId:target.id,reason:'Asignación Preview'}]);
  setMovements(m=>[...m,{id:'mov-ui-'+Date.now(),kind:'comercial',sociedad:societyOf(v),vehicleId:v.id,vin:v.vin||null,projectId:target.id,originRef:v.projectId||'Disponible',destinationRef:target.id,reason:'Asignación Preview'}]);
  setMessage('Asignación ficticia registrada; la operación real mantendrá vehicle.projectId como autoridad.');
 };
 const move=v=>{
  if(!canWrite(user))return;
  setMovements(m=>[...m,{id:'mov-ui-'+Date.now(),kind:'fisico',sociedad:societyOf(v),vehicleId:v.id,vin:v.vin||null,originRef:v.location,destinationRef:'Taller',reason:'Movimiento manual Preview'}]);
  setMessage('Movimiento físico ficticio registrado.');
 };
 if(selected){
  const v=vehicles.find(x=>x.id===selected)||inv.vehicles.find(x=>x.id===selected);
  return h('div',null,h('button',{onClick:()=>setSelected(null),style:btn},'← Existencias'),h(VehicleCard2027,{vehicle:costSafe(v,user),user,movements:movements.filter(m=>m.vehicleId===v.id||m.vin===v.vin),reservations:reservations.filter(r=>r.vehicleId===v.id||r.vin===v.vin),project:projectById.get(v.projectId),onReserve:()=>doReserve(v),onAssign:()=>doAssign(v),onMove:()=>move(v)}));
 }
 if(mode==='movimientos'){
  return h('div',null,
   h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}},['','fisico','comercial','propiedad'].map(k=>h('button',{key:k,style:btn,onClick:()=>setQuery(k)},k||'Todos'))),
   h('div',{className:'card'},movements.filter(m=>!query||m.kind===query||JSON.stringify(m).toLowerCase().includes(query.toLowerCase())).map(m=>h('div',{key:m.id,style:{padding:'10px 6px',borderBottom:'1px solid var(--b2)',fontSize:12}},
    h('strong',null,m.kind),' · ',m.vin||m.stockItemId||m.vehicleId,' · ',m.originRef||'—',' → ',m.destinationRef||'—',
    m.requiresIntercompany&&h('div',{style:{fontSize:10,fontWeight:700,marginTop:3}},'Requiere operación intercompañía formal')
   )))
  );
 }
 return h('div',null,
  message&&h('div',{className:'card',style:{padding:10,marginBottom:10,fontSize:12}},message),
  h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}},
   h('input',{value:query,onChange:e=>setQuery(e.target.value),placeholder:'Buscar VIN, proyecto, ubicación…',style:{minHeight:44,flex:'1 1 220px'}}),
   h('select',{value:sociedad,onChange:e=>setSociedad(e.target.value),style:{minHeight:44,width:'auto'}},h('option',{value:''},'Todas las sociedades'),h('option',{value:'BROKING'},'BROKING'),h('option',{value:'SATHRI'},'SATHRI')),
   h('select',{value:availability,onChange:e=>setAvailability(e.target.value),style:{minHeight:44,width:'auto'}},['','disponible','reservado','asignado'].map(x=>h('option',{key:x,value:x},x||'Toda disponibilidad')))
  ),
  h('div',{style:{fontSize:11,fontWeight:700,margin:'12px 0 6px'}},'Vehículos · '+filtered.length),
  h('div',{className:'card'},
   h('div',{className:'tbl-scroll',style:{overflowX:'auto'}},h('table',{style:{fontSize:12}},
    h('thead',null,h('tr',null,['VIN','UNIDAD','UBICACIÓN','DISPONIBILIDAD','PROYECTO','TRAZA',''].map(x=>h('td',{key:x,style:{padding:'8px 6px',fontSize:10,color:'var(--t2)'}},x)))),
    h('tbody',null,filtered.map(v=>h('tr',{key:v.id,style:{borderTop:'1px solid var(--b2)'}},
     h('td',{style:{padding:8,fontFamily:'monospace'}},v.vin||'—'),h('td',{style:{padding:8}},[v.marca,v.modelo].filter(Boolean).join(' ')||'—'),
     h('td',{style:{padding:8}},v.location),h('td',{style:{padding:8}},v.availability),h('td',{style:{padding:8}},v.project||'Sin proyecto'),
     h('td',{style:{padding:8}},v.assignmentTrace),h('td',{style:{padding:8}},h('button',{style:btn,onClick:()=>setSelected(v.id)},'Abrir'))
    )))
   )),
  ),
  h('div',{style:{fontSize:11,fontWeight:700,margin:'14px 0 6px'}},'Artículos por cantidad · '+stock.length),
  h('div',{className:'card'},stock.map(x=>h('div',{key:x.id,style:{display:'grid',gridTemplateColumns:'minmax(160px,1fr) repeat(4,auto)',gap:10,padding:10,borderBottom:'1px solid var(--b2)',fontSize:12}},
   h('div',null,h('strong',null,x.description),h('div',{style:{fontSize:10,color:'var(--t3)'}},x.catalogId+' · '+x.sociedad)),
   h('div',null,'Exist. ',x.onHand),h('div',null,'Reserv. ',x.reserved),h('div',null,'Asign. ',x.assigned),h('div',null,'Disp. ',x.available)
  )))
 );
}
