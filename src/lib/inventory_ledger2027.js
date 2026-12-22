// LP-2027-DEV-006 — libro demo append-only. Persistencia productiva OFF.
export const LP2027_INVENTORY_PERSISTENCE=false;
const clone=v=>structuredClone(v);
const admin=u=>u?.role==='admin';
export function createDemoInventoryLedger2027(seed=[]){
 let rows=seed.map(clone);
 const append=(movement,user)=>{
   if(!admin(user))throw new Error('no autorizado');
   if(!['BROKING','SATHRI'].includes(movement?.sociedad))throw new Error('sociedad inválida');
   if(!['fisico','comercial','propiedad'].includes(movement?.kind))throw new Error('tipo de movimiento inválido');
   if(movement.kind==='propiedad'&&!movement.evidenceRef)throw new Error('evidencia requerida para propiedad');
   if(movement.stockItemId){
     const current=rows.filter(r=>r.stockItemId===movement.stockItemId).reduce((s,r)=>s+(Number(r.qty)||0),0);
     if(current+(Number(movement.qty)||0)<0)throw new Error('inventario negativo no permitido');
   }
   const row={...clone(movement),id:movement.id||('M-DEMO-'+(rows.length+1)),createdAt:new Date().toISOString(),
     requiresIntercompany:!!(movement.originSociedad&&movement.destinationSociedad&&movement.originSociedad!==movement.destinationSociedad)};
   rows=[...rows,row]; return clone(row);
 };
 return {list(_user,filters={}){return rows.filter(r=>(!filters.sociedad||r.sociedad===filters.sociedad)&&(!filters.projectId||r.projectId===filters.projectId)&&(!filters.kind||r.kind===filters.kind)).map(clone);},append};
}
export function createProductiveInventoryLedger2027(){
 if(!LP2027_INVENTORY_PERSISTENCE)throw new Error('LP2027_INVENTORY_PERSISTENCE=false');
 throw new Error('adaptador productivo no activado');
}
