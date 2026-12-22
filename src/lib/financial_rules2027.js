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
 // Historical orders with no validated state or IVA basis are never assumed
 // to be commitments; the caller must withhold any total dependent on them.
 const orders=(ordenes||[]).map(oc=>{
  const amounts=ocAmountsV2(oc);
  const pending=!oc.ocStateV2||!amounts.known;
  const committed=!pending&&['confirmada','en_expediente'].includes(oc.ocStateV2);
  return {...oc,pending,committed,baseIva:pending?'IVA/estado por confirmar':amounts.lines.every(l=>l.ivaBasis==='mas_iva')?'precioUnit sin IVA':amounts.lines.every(l=>l.ivaBasis==='incluye_iva')?'IVA incluido':'IVA explícito por partida',
   lines:amounts.lines.map(l=>({...l,subtotal:l.breakdown?.subtotal??null,iva:l.breakdown?.iva??null,total:l.breakdown?.total??null})),
   subtotal:amounts.subtotal,iva:amounts.iva,total:amounts.total};
 });
 const recognized=orders.filter(o=>o.committed);
 const pending=orders.filter(o=>o.pending);
 const sum=k=>Math.round(recognized.reduce((s,o)=>s+Math.round(o[k]*100),0))/100;
 return {orders,recognized,pending,subtotal:sum('subtotal'),iva:sum('iva'),total:sum('total')};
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
