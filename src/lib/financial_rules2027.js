import {ocAmountsV2} from './oc_v2.js';
import {getPermissions} from './permissions.js';
// P03-06 — reglas financieras aprobadas Santiago + Mau.
// Preview-only hasta autorización productiva separada.
export const IVA_RATE_2027=0.16;
export const RETURN_CASHOUT_RATE_2027=0.04;

const n=v=>v===null||v===undefined||v===''?0:Number(v)||0;

export function moneyBreakdownFromSubtotal(subtotal,ivaRate=IVA_RATE_2027){
 const s=n(subtotal),iva=s*n(ivaRate);
 return {subtotal:s,iva,total:s+iva};
}

export function moneyBreakdownFromTotal(total,ivaRate=IVA_RATE_2027){
 const t=n(total),subtotal=t/(1+n(ivaRate)),iva=t-subtotal;
 return {subtotal,iva,total:t};
}

export function purchaseOrderTotals2027(ordenes=[]){
 let subtotal=0;
 const orders=(ordenes||[]).filter(oc=>!oc.ocStateV2||['confirmada','en_expediente'].includes(oc.ocStateV2)).map(oc=>{
  if(oc.ocStateV2){const x=ocAmountsV2(oc);if(!x.known)throw Error('OC V2 sin base IVA');subtotal+=x.subtotal;return {...oc,baseIva:'IVA explícito por partida',lines:x.lines.map(l=>({...l,...l.breakdown})),subtotal:x.subtotal,iva:x.iva,total:x.total};}
  let ocSubtotal=0;
  const lines=(oc.partidas||[]).map(p=>{
   const cantidad=n(p.cantidad),precioUnit=n(p.precioUnit);
   const lineSubtotal=cantidad*precioUnit;
   ocSubtotal+=lineSubtotal;
   return {...p,cantidad,precioUnit,...moneyBreakdownFromSubtotal(lineSubtotal)};
  });
  const totals=moneyBreakdownFromSubtotal(ocSubtotal);
  subtotal+=ocSubtotal;
  return {...oc,baseIva:'precioUnit sin IVA',lines,...totals};
 });
 return {orders,subtotal,iva:orders.reduce((s,o)=>s+o.iva,0),total:orders.reduce((s,o)=>s+o.total,0)};
}

export function returnCashoutCost2027(invoiceSubtotal){
 const subtotal=n(invoiceSubtotal);
 return {invoiceSubtotal:subtotal,rate:RETURN_CASHOUT_RATE_2027,cost:subtotal*RETURN_CASHOUT_RATE_2027};
}

export function flowSpecialCosts2027(cot={},calc={}){
 // calcCotizacion ya resuelve correctamente base/valor, unidades y llevaIVA.
 // Flujo consume sus totales resultantes para no reinterpretar r.monto/f.monto.
 const returnsTotal=n(calc.totalRetornos);
 const bondsTotal=n(calc.totalFianzas);
 return {returnsTotal,bondsTotal};
}

export function canReadEconomics2027(user={}){
 return getPermissions(user).verEconomia;
}
export function canWriteEconomics2027(user={}){
 return getPermissions(user).editarEconomia;
}
