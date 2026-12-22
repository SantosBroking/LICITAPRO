// LP-2027-DEV-005 — recepciones append-only demo. Persistencia productiva OFF.
export const LP2027_SUPPLY_PERSISTENCE=false;
const clone=v=>structuredClone(v);
const admin=u=>u?.role==='admin';
export function createDemoReceipts2027(seed=[]){
 let rows=seed.map(clone);
 const activeVin=vin=>rows.some(r=>(r.lines||[]).some(l=>l.qty>0&&l.vin&&String(l.vin).toLowerCase()===String(vin).toLowerCase()));
 const add=(input,user,kind='receipt')=>{
   if(!admin(user))throw new Error('no autorizado');
   if(!['BROKING','SATHRI'].includes(input?.sociedad))throw new Error('sociedad inválida');
   if(!input?.idempotencyKey)throw new Error('idempotencyKey requerido');
   if(rows.some(r=>r.idempotencyKey===input.idempotencyKey))throw new Error('recepción duplicada');
   for(const l of input.lines||[])if(l.vin&&Number(l.qty)>0&&activeVin(l.vin))throw new Error('VIN ya recibido activamente');
   const lines=(input.lines||[]).map(l=>({...clone(l),incident:l.pendingBefore!=null&&Math.abs(Number(l.qty)||0)>Math.abs(Number(l.pendingBefore)||0)}));
   const row={...clone(input),kind,lines,id:input.id||('R-DEMO-'+(rows.length+1)),createdAt:new Date().toISOString()};
   rows=[...rows,row];return clone(row);
 };
 return {
   list(user,filters={}){return rows.filter(r=>(!filters.sociedad||r.sociedad===filters.sociedad)).map(clone);},
   register(input,user){return add(input,user,'receipt');},
   correct(originalId,input,user){if(!rows.some(r=>r.id===originalId))throw new Error('recepción original no encontrada');return add({...input,correctsReceiptId:originalId},user,'correction');},
   return(originalId,input,user){if(!rows.some(r=>r.id===originalId))throw new Error('recepción original no encontrada');return add({...input,correctsReceiptId:originalId},user,'return');},
 };
}
export function createProductiveReceipts2027(){
 if(!LP2027_SUPPLY_PERSISTENCE)throw new Error('LP2027_SUPPLY_PERSISTENCE=false');
 throw new Error('adaptador productivo no activado');
}
