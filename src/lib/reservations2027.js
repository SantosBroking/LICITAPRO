// LP-2027-DEV-006 — reservas/asignaciones demo, atómicas en memoria.
export const LP2027_INVENTORY_PERSISTENCE=false;
const clone=v=>structuredClone(v);
const admin=u=>u?.role==='admin';
const subjectKey=r=>r.vehicleId?('vehicle:'+r.vehicleId):r.vin?('vin:'+String(r.vin).toLowerCase()):r.stockItemId?('stock:'+r.stockItemId):null;
export function createDemoReservations2027(seed=[],deps={}){
 let rows=seed.map(clone);
 const stockAvailable=id=>Number(deps.getAvailableQty?.(id)??Infinity);
 const activeFor=key=>rows.find(r=>r.status==='activa'&&subjectKey(r)===key);
 const add=(kind,input,user)=>{
   if(!admin(user))throw new Error('no autorizado');
   if(!['BROKING','SATHRI'].includes(input?.sociedad))throw new Error('sociedad inválida');
   const key=subjectKey(input);if(!key)throw new Error('sujeto requerido');
   const individualized=!!(input.vehicleId||input.vin);
   const existing=individualized?activeFor(key):null;if(existing)throw new Error('doble compromiso: '+existing.projectId);
   if(input.stockItemId){
     const committed=rows.filter(r=>r.status==='activa'&&r.stockItemId===input.stockItemId).reduce((s,r)=>s+(Number(r.qty)||0),0);
     if(committed+(Number(input.qty)||0)>stockAvailable(input.stockItemId))throw new Error('compromiso excede existencias disponibles');
   }
   const row={...clone(input),id:input.id||('RES-DEMO-'+(rows.length+1)),kind,status:'activa',createdAt:new Date().toISOString()};
   rows=[...rows,row];return clone(row);
 };
 const close=(id,status,user,extra={})=>{
   if(!admin(user))throw new Error('no autorizado');
   const i=rows.findIndex(r=>r.id===id);if(i<0)throw new Error('compromiso no encontrado');
   rows[i]={...rows[i],status,...extra,updatedAt:new Date().toISOString()};return clone(rows[i]);
 };
 return {
   list(_user,filters={}){return rows.filter(r=>(!filters.projectId||r.projectId===filters.projectId)&&(!filters.status||r.status===filters.status)).map(clone);},
   reserve(input,user){return add('reserva',input,user);},
   assign(input,user){return add('asignacion',input,user);},
   release(id,user){return close(id,'liberada',user);},
   reassign(id,input,user){
     if(!input?.reason)throw new Error('motivo requerido');
     const prior=close(id,'sustituida',user);
     const next=add('asignacion',input,user);
     rows=rows.map(r=>r.id===prior.id?{...r,replacedById:next.id}:r);
     return {previous:clone(rows.find(r=>r.id===prior.id)),current:next};
   }
 };
}
export function createProductiveReservations2027(){
 if(!LP2027_INVENTORY_PERSISTENCE)throw new Error('LP2027_INVENTORY_PERSISTENCE=false');
 throw new Error('adaptador productivo no activado');
}
