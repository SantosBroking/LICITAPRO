// LP-2027-DEV-005 — funciones puras server-side; no crea función Vercel nueva.
const SOCIEDADES=new Set(['BROKING','SATHRI']);
export function authorizeSupply2027(user,action){
 if(!user||user.role!=='admin')return {ok:false,error:'no autorizado'};
 return {ok:true,action};
}
export function validatePurchaseOrder2027(input){
 if(!input||!SOCIEDADES.has(input.sociedad))return {ok:false,error:'sociedad inválida'};
 if(input.project_id!==null&&input.project_id!==undefined)return {ok:false,error:'OC standalone debe tener project_id nulo'};
 return {ok:true};
}
export function validateReceipt2027(input){
 if(!input||!SOCIEDADES.has(input.sociedad))return {ok:false,error:'sociedad inválida'};
 if(!input.idempotencyKey)return {ok:false,error:'idempotencyKey requerido'};
 if(!['project_oc','standalone_oc','without_oc'].includes(input.originKind))return {ok:false,error:'origen inválido'};
 return {ok:true};
}
export function sanitizeSupplyPayload2027(payload,user){
 if(user?.role==='admin')return payload;
 const x=structuredClone(payload||{});
 for(const k of ['subtotal','iva','total','precioUnit','precioTotal','costo','monto'])delete x[k];
 if(Array.isArray(x.partidas))x.partidas=x.partidas.map(p=>sanitizeSupplyPayload2027(p,user));
 if(Array.isArray(x.lines))x.lines=x.lines.map(p=>sanitizeSupplyPayload2027(p,user));
 return x;
}
