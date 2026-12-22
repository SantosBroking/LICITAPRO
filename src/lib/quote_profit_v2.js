// B7: read-only view of the existing engine. Never rewrite stored snapshots.
import {calcCotizacion} from './calc.js';
const cents=n=>Math.round((Number(n)||0)*100);
const peso=n=>n/100;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
export const PROFIT_LABELS_V2=Object.freeze({
 before:'Utilidad antes de IVA',
 projected:'Utilidad proyectada interna — supuesto interno, no es tratamiento fiscal',
 marginCost:'Margen sobre costo sin IVA',
 marginProjectedCost:'Margen proyectado sobre costo sin IVA',
 fiscal:'Vista contable y fiscal (informativa)'
});
// Existing engine uses pctIvaUtil || .5. Preserve its historical behavior for
// historical records; new edits with a zero assumption explicitly disable it.
export function projectionRatioV2(cot={}){
 return cot.ivaSelectivo===false?0:Number(cot.pctIvaUtil||.5);
}
export function changeProjectionRatioV2(cot,pct){
 const n=Number(pct);
 if(!Number.isFinite(n)||n<0||n>100)throw Error('El supuesto interno debe estar entre 0 y 100%');
 return {...cot,ivaSelectivo:n>0,pctIvaUtil:n/100,pctIvaSat:1-n/100};
}
export function explicitProjectionDefaultsV2(cot={}){
 return {...cot,pctIvaUtil:cot.pctIvaUtil??.5,pctIvaSat:cot.pctIvaSat??.5,ivaSelectivo:cot.ivaSelectivo!==false};
}
// Allocate integer cents by weights and deterministic largest remainder.
function allocate(total,weights){
 const abs=Math.abs(total),sign=total<0?-1:1;
 if(!weights.length)return [];
 let w=weights.map(v=>Math.max(0,Number(v)||0)),den=sum(w);
 if(!den){w=w.map(()=>1);den=w.length;}
 const exact=w.map(v=>abs*v/den),out=exact.map(Math.floor);
 const order=exact.map((v,i)=>({i,f:v-out[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
 let left=abs-sum(out);for(let j=0;j<left;j++)out[order[j%order.length].i]++;
 return out.map(v=>v*sign);
}
function reconcile(total,values){
 const out=values.map(cents);if(out.length)out[out.length-1]+=total-sum(out);return out;
}
function baseGroups(cot){
 const active=(cot.partidas||[]).filter(p=>p.activo&&p.cantidad>0);
 const noCommon={...cot,retornos:[],fianzas:[],servicios:[]};
 const units=sum(active.map(p=>Number(p.cantidad)));
 let groups=active.map(p=>{
  const only={...noCommon,partidas:[p]};
  if(cot.soloEquipo&&cot.modoEquipo==='monto')only.montoGanar=(Number(cot.montoGanar)||0)*Number(p.cantidad)/units;
  return {id:p.id,label:[p.id,p.marca,p.modelo,p.version].filter(Boolean).join(' '),qty:Number(p.cantidad),calc:calcCotizacion(only)};
 });
 if(!groups.length&&(cot.equipo||[]).some(e=>e.usar&&Number(e.cantidadGlobal)>0)){
  const calc=calcCotizacion({...noCommon,partidas:[]});groups.push({id:'equipment',label:'Equipo sin vehículos',qty:calc.unidades,calc});
 }
 for(const [i,s] of (cot.servicios||[]).entries()){
  if(!s.usar||Number(s.cantidad)<=0)continue;
  groups.push({id:'service-'+(s.id||i),label:s.nombre||s.descripcion||'Servicio '+(i+1),qty:Number(s.cantidad),service:true,calc:calcCotizacion({...noCommon,partidas:[],equipo:[],servicios:[s]})});
 }
 if(!groups.length)groups.push({id:'common',label:'Conceptos generales',qty:0,calc:calcCotizacion({...noCommon,partidas:[],equipo:[]})});
 return groups;
}
export function buildQuoteProfitV2(cot={},canonical=calcCotizacion(cot)){
 const groups=baseGroups(cot),sales=reconcile(cents(canonical.ventaSIVA),groups.map(g=>g.calc.ventaSIVA));
 const salesTax=reconcile(cents(canonical.ivaVenta),groups.map(g=>g.calc.ivaVenta));
 const costDirectTarget=cents(canonical.costoTotalSIVA)-cents(canonical.costoRetornosSIVA)-cents(canonical.costoFianzasSIVA);
 const direct=reconcile(costDirectTarget,groups.map(g=>g.calc.costoTotalSIVA));
 const saleWeights=sales.map((v,i)=>Math.max(0,v+salesTax[i]));
 const fallback=groups.map(g=>g.qty);
 const weights=sum(saleWeights)>0?saleWeights:fallback;
 let common=groups.map(()=>0);
 // Each shared cost uses the same engine (including VAT treatment); only
 // distribution differs: explicit per-unit costs by engine units, otherwise sales.
 for(const [key,field] of [['retornos','costoRetornosSIVA'],['fianzas','costoFianzasSIVA']]){
  let distributed=groups.map(()=>0);
  for(const item of (cot[key]||[]).filter(x=>x.activo)){
   const cc=calcCotizacion({...cot,retornos:[],fianzas:[],[key]:[item]});
   const ww=item.base==='Monto fijo por unidad'?groups.map(g=>g.service?0:g.qty):weights;
   const alloc=allocate(cents(cc[field]),sum(ww)>0?ww:weights);
   distributed=distributed.map((v,i)=>v+alloc[i]);
  }
  const residual=cents(canonical[field])-sum(distributed);
  const rest=allocate(residual,weights);
  common=common.map((v,i)=>v+distributed[i]+rest[i]);
 }
 const assumed=allocate(cents(canonical.ivaAUtilidad),weights);
 const base=sales.map((v,i)=>v-direct[i]-common[i]);
 // Reconcile roundoff against authoritative totals, preserving each saved calculation.
 base[base.length-1]+=cents(canonical.utilBruta)-sum(base);
 const projected=base.map((v,i)=>v+assumed[i]);
 projected[projected.length-1]+=cents(canonical.utilNeta)-sum(projected);
 const rows=groups.map((g,i)=>({
  id:g.id,label:g.label,qty:g.qty,
  saleBeforeVat:peso(sales[i]),saleWithVat:peso(sales[i]+salesTax[i]),directCost:peso(direct[i]),commonCost:peso(common[i]),
  costBeforeVat:peso(direct[i]+common[i]),profitBeforeVat:peso(base[i]),assumption:peso(assumed[i]),projectedProfit:peso(projected[i]),
  projectedPerUnit:g.qty?peso(projected[i])/g.qty:null,beforePerUnit:g.qty?peso(base[i])/g.qty:null,
  marginOnCost:direct[i]+common[i]>0?projected[i]/(direct[i]+common[i]):null
 }));
 const vatService=Number(canonical.ivaServ)||0,vatBase=Number(canonical.ivaAcreditable)||0;
 return {rows,totals:{saleBeforeVat:peso(cents(canonical.ventaSIVA)),saleWithVat:peso(cents(canonical.ventaTotal)),costBeforeVat:peso(cents(canonical.costoTotalSIVA)),profitBeforeVat:peso(cents(canonical.utilBruta)),assumption:peso(cents(canonical.ivaAUtilidad)),projectedProfit:peso(cents(canonical.utilNeta)),marginOnCost:canonical.costoTotalSIVA>0?canonical.margen:null,projectedMarginOnCost:canonical.costoTotalSIVA>0?canonical.margenNeto:null},
 fiscal:{profitBeforeVat:peso(cents(canonical.utilBruta)),vatTransferred:peso(cents(canonical.ivaVenta)),vatPotentialCredit:peso(cents(vatBase+vatService)),vatDifference:peso(cents((Number(canonical.ivaVenta)||0)-vatBase-vatService)),serviceVat:peso(cents(vatService)),legacyProjectionVatBase:peso(cents(canonical.ivaSobrante))},
 ratio:projectionRatioV2(cot)};
}
