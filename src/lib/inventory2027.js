// LP-2027-DEV-006 — selectores/operaciones demo. vehicle.projectId sigue siendo autoridad.
const clone=v=>structuredClone(v);
export function vehicleDimensions2027(vehicle={},context={}){
 const delivery=['Entregada','Cobrada'].includes(vehicle.statusEntrega)?'Entregado':'Pendiente';
 const financial=vehicle.statusEntrega==='Cobrada'?'Cobro registrado en statusEntrega':'Dato no disponible';
 return {
   abastecimiento: context.supplyStatus||'Dato no disponible',
   disponibilidad: vehicle.projectId?'Asignado':'Disponible',
   ubicacion: vehicle.ubicacion?vehicle.ubicacion+' — declarada, sin movimiento':'Dato no disponible',
   ejecucion: vehicle.statusEntrega==='En armadora'?'En armadora — mezcla legacy ubicación/ejecución':'Dato no disponible',
   entrega: delivery,
   documentacion: vehicle.statusDocs||'Dato no disponible',
   financiera: context.isAdmin?financial:'Restringido',
 };
}
export function buildInventory2027({vehicles=[],stockItems=[],movements=[],reservations=[],projects=[]}={}){
 const byProject=new Map(projects.map(p=>[p.id,p]));
 const vehicleRows=vehicles.map(v=>{
   const active=reservations.find(r=>r.status==='activa'&&(r.vehicleId===v.id||(v.vin&&r.vin===v.vin)));
   const effectiveProjectId=active?.kind==='asignacion'?active.projectId:v.projectId;
   return {
     ...clone(v),kind:'vehicle',projectId:effectiveProjectId||null,project:byProject.get(effectiveProjectId)?.name||null,
     availability:effectiveProjectId?'asignado':(active?.kind==='reserva'?'reservado':'disponible'),
     location:(movements.filter(m=>m.vehicleId===v.id||m.vin===v.vin).slice(-1)[0]?.destinationRef)||v.ubicacion||'Dato no disponible',
     assignmentTrace:active?.kind==='asignacion'?'trazada':(v.projectId?'Asignación legacy sin movimiento':active?.kind==='reserva'?'reserva activa':'sin compromiso activo'),
   };
 });
 const quantityRows=stockItems.map(item=>{
   const onHand=movements.filter(m=>m.stockItemId===item.id).reduce((s,m)=>s+(Number(m.qty)||0),0);
   const active=reservations.filter(r=>r.stockItemId===item.id&&r.status==='activa');
   const reserved=active.filter(r=>r.kind==='reserva').reduce((s,r)=>s+(Number(r.qty)||0),0);
   const assigned=active.filter(r=>r.kind==='asignacion').reduce((s,r)=>s+(Number(r.qty)||0),0);
   return {...clone(item),kind:'quantity',onHand,reserved,assigned,committed:reserved+assigned,available:onHand-reserved-assigned};
 });
 return {vehicles:vehicleRows,stockItems:quantityRows};
}
export function assignVehicleAtomic2027({vehicle,projectId,sociedad,reservations,ledger,user,reason='Asignación'}){
 if(user?.role!=='admin')throw new Error('no autorizado');
 const original=clone(vehicle);
 try{
   const commitment=reservations.assign({vehicleId:vehicle.id,vin:vehicle.vin||null,projectId,sociedad,reason},user);
   const movement=ledger.append({kind:'comercial',sociedad,vehicleId:vehicle.id,vin:vehicle.vin||null,projectId,reason,originRef:vehicle.projectId||'Disponible',destinationRef:projectId},user);
   vehicle.projectId=projectId;
   return {vehicle:clone(vehicle),commitment,movement};
 }catch(e){
   Object.assign(vehicle,original);
   throw e;
 }
}
