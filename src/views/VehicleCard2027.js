import {h} from '../lib/core.js';
import {vehicleDimensions2027} from '../lib/inventory2027.js';
const btn={minHeight:44,padding:'8px 12px'};
export default function VehicleCard2027({vehicle={},user,movements=[],reservations=[],project,projects=[],onReserve,onAssign,onMove}){
 const d=vehicleDimensions2027(vehicle,{isAdmin:user?.role==='admin'});
 const active=reservations.find(r=>r.status==='activa');
 const isAssigned=!!project||active?.kind==='asignacion';
 const isReserved=!isAssigned&&active?.kind==='reserva';
 const assignLabel=isAssigned?'Reasignar':isReserved?'Convertir reserva':'Asignar';
 const dims=[['Abastecimiento',d.abastecimiento],['Disponibilidad comercial',d.disponibilidad],['Ubicación',d.ubicacion],['Ejecución',d.ejecucion],['Entrega',d.entrega],['Documentación',d.documentacion],['Financiera',d.financiera]];
 return h('div',null,
  h('div',{className:'card',style:{marginBottom:10}},
   h('h2',{style:{margin:'0 0 4px'}},vehicle.vin||vehicle.id||'Vehículo'),
   h('div',{style:{fontSize:12,color:'var(--t2)'}},[vehicle.marca,vehicle.modelo,vehicle.version,vehicle.ano,vehicle.color].filter(Boolean).join(' · ')),
   h('div',{style:{fontSize:11,marginTop:6}},'Sociedad de recepción · '+(vehicle.sociedadRecepcion||'Sin registrar')+' · Orden de origen · '+(vehicle.originOcId||'Sin referencia')),
   project&&h('div',{style:{fontSize:11,marginTop:3}},'Proyecto actual: '+[project.name||project.id,project.dependencia||project.clienteNombre,project.company||project.empresaLicitante].filter(Boolean).join(' · '))
  ),
  h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:8,marginBottom:10}},dims.map(([label,value])=>h('div',{key:label,className:'card',style:{padding:10}},h('div',{style:{fontSize:10,color:'var(--t3)'}},label),h('div',{style:{fontSize:12,fontWeight:600,marginTop:3}},String(value))))),
  user?.role==='admin'&&h('div',null,
   h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:6}},
    !isAssigned&&!isReserved&&h('button',{style:btn,onClick:onReserve},'Reservar'),
    h('button',{style:btn,onClick:onAssign},assignLabel),
    h('button',{style:btn,onClick:onMove},'Mover físicamente')
   ),
   isAssigned&&h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:12}},'La unidad ya está asignada. Reasignar requiere la autorización correspondiente.'),
   isReserved&&h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:12}},'Existe una reserva activa. La siguiente asignación se tratará como conversión de reserva.')
  ),
  h('div',{className:'card',style:{marginBottom:10}},h('strong',null,'Movimientos'),movements.length?movements.map(m=>h('div',{key:m.id,style:{fontSize:11,padding:'7px 0',borderTop:'1px solid var(--b2)'}},m.kind+' · '+(m.originRef||'—')+' → '+(m.destinationRef||'—')+' · '+(m.reason||''))):h('div',{style:{fontSize:11,color:'var(--t3)',marginTop:6}},'Sin movimientos nuevos — registro legacy.')),
  h('div',{className:'card'},h('strong',null,'Reservas y asignaciones'),reservations.length?reservations.map(r=>{const p=projects.find(x=>x.id===r.projectId);return h('div',{key:r.id,style:{fontSize:11,padding:'7px 0',borderTop:'1px solid var(--b2)'}},r.kind+' · '+r.status+' · '+(r.operation||'')+' · '+(p?[p.name||p.id,p.dependencia||p.clienteNombre,p.company||p.empresaLicitante].filter(Boolean).join(' · '):r.projectId));}):h('div',{style:{fontSize:11,color:'var(--t3)',marginTop:6}},'Sin reservas registradas.'))
 );
}
