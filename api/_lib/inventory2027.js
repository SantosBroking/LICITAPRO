// LP-2027-DEV-006 — manejadores puros, sin nueva función serverless.
const SOCIEDADES=new Set(['BROKING','SATHRI']);
export function authorizeInventory2027(user){return user?.role==='admin'?{ok:true}:{ok:false,error:'no autorizado'};}
export function validateInventoryMovement2027(input){
 if(!input||!SOCIEDADES.has(input.sociedad))return {ok:false,error:'sociedad inválida'};
 if(!['fisico','comercial','propiedad'].includes(input.kind))return {ok:false,error:'tipo inválido'};
 if(input.kind==='propiedad'&&!input.evidenceRef)return {ok:false,error:'evidencia requerida'};
 return {ok:true};
}
export function validateReservation2027(input){
 if(!input||!SOCIEDADES.has(input.sociedad))return {ok:false,error:'sociedad inválida'};
 if(!['reserva','asignacion'].includes(input.kind))return {ok:false,error:'tipo inválido'};
 return {ok:true};
}
export function sanitizeInventoryPayload2027(payload,user){
 if(user?.role==='admin')return payload;
 const x=structuredClone(payload||{});
 for(const k of ['costo','cost','precioUnitario','precioTotal','iva','facturaAgencia','facturaEquipo','facturaIntermedia','facturaGobierno','monto','total']) delete x[k];
 return x;
}
