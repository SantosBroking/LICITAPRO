// P03-06 — modelo financiero estructurado Preview-only dentro de project.finance2027.
// No crea tablas remotas ni escribe project_financials.
import {moneyBreakdownFromSubtotal,IVA_RATE_2027,returnCashoutCost2027} from './financial_rules2027.js';

const n=v=>v===null||v===undefined||v===''?0:Number(v)||0;
const nonneg=v=>Math.max(0,n(v));
const nullable=v=>v===null||v===undefined||v===''?null:Number(v);
const uid=prefix=>prefix+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);

// QA-02 / P-03: rechazo a nivel de campo para los controles numéricos de la
// captura financiera. Devuelve false si el valor no debe guardarse: entrada
// inválida del navegador (p. ej. "-" a medio escribir) o número negativo.
export function isNegativeInputAttempt2027(value){
 return typeof value==='string'&&value.trim().startsWith('-');
}
export function acceptNonNegativeInput2027(value,badInput=false){
 if(badInput||isNegativeInputAttempt2027(value))return false;
 if(value===''||value===null||value===undefined)return true;
 const v=Number(value);
 return Number.isFinite(v)&&v>=0;
}

export function emptyFinance2027(){
 return {
  version:4,
  ceilingValue:null,
  offerValue:null,
  contractValue:null,
  cashEvents:[],
  indirectCosts:[],
  funding:[],
  inventoryHistoricalCost:null,
  inventoryAssignedDate:'',
  inventoryCostReconciled:false,
  otherDisbursements:[],
  returnEvents:[],
  bondEvents:[],
  intercompany:[],
  financialCloseConfirmed:false,
  financialCloseDate:'',
  financialClosedBy:'',
 };
}

export function normalizeFinance2027(value={}){
 const f={...emptyFinance2027(),...(value||{})};
 return {
  ...f,
  cashEvents:Array.isArray(f.cashEvents)?f.cashEvents:[],
  indirectCosts:Array.isArray(f.indirectCosts)?f.indirectCosts:[],
  funding:Array.isArray(f.funding)?f.funding:[],
  otherDisbursements:Array.isArray(f.otherDisbursements)?f.otherDisbursements:[],
  returnEvents:Array.isArray(f.returnEvents)?f.returnEvents:[],
  bondEvents:Array.isArray(f.bondEvents)?f.bondEvents:[],
  intercompany:Array.isArray(f.intercompany)?f.intercompany.map(x=>({...x,eliminateInConsolidation:true})):[],
 };
}

export function makeCashEvent2027(type='cobro'){
 return {id:uid('cash'),type:type==='pago'?'pago':'cobro',counterparty:'',estimatedSubtotal:null,estimatedDate:'',realSubtotal:null,realDate:'',status:'estimado',documentRef:'',obligationRef:'',note:''};
}
export function makeIndirectCost2027(){
 return {id:uid('indirect'),concept:'',subtotal:null,assignedAt:'',evidenceRef:'',note:''};
}
export function makeFunding2027(){
 return {id:uid('funding'),fundingSource:'',principal:null,rateOrCost:null,startDate:'',endDate:'',financialCostReal:null,note:''};
}
export function makeOtherDisbursement2027(){
 return {id:uid('other'),concept:'',subtotal:null,realDate:'',note:''};
}
export function makeReturnEvent2027(){
 return {id:uid('return'),concept:'Retorno',subtotal:null,effectiveDate:'',evidenceRef:'',note:''};
}
export function makeBondEvent2027(){
 return {id:uid('bond'),concept:'Fianza',subtotal:null,issuedDate:'',evidenceRef:'',note:''};
}
export function makeIntercompanyEvent2027(){
 return {id:uid('interco'),counterpartyCompany:'',concept:'',direction:'cost',subtotal:null,realDate:'',eliminateInConsolidation:true,note:''};
}


function datedCapitalStats2027(f){
 const byDate=new Map();
 const push=(date,amount)=>{
  if(!date||!Number.isFinite(Number(amount))||Number(amount)===0)return;
  byDate.set(String(date),(byDate.get(String(date))||0)+Number(amount));
 };
 for(const e of f.cashEvents){
  if(e.type==='pago'&&e.realDate)push(e.realDate,nonneg(e.realSubtotal));
  if(e.type==='cobro'&&e.realDate)push(e.realDate,-nonneg(e.realSubtotal));
 }
 for(const x of f.otherDisbursements)if(x.realDate)push(x.realDate,nonneg(x.subtotal));
 if(nonneg(f.inventoryHistoricalCost)!==0){
  if(!f.inventoryAssignedDate)return {averagePositive:null,maxExposure:null,days:null,start:null,end:null,reason:'Inventario sin fecha de asignación'};
  push(f.inventoryAssignedDate,nonneg(f.inventoryHistoricalCost));
 }
 const dates=[...byDate.keys()].sort();
 if(!dates.length)return {averagePositive:null,maxExposure:null,days:null,start:null,end:null,reason:'Sin eventos de capital fechados'};
 let balance=0,maxExposure=0,weightedPositive=0,last=new Date(dates[0]+'T00:00:00Z');
 for(const date of dates){
  const d=new Date(date+'T00:00:00Z'),days=(d-last)/86400000;
  weightedPositive+=Math.max(0,balance)*days;
  balance+=byDate.get(date)||0;
  maxExposure=Math.max(maxExposure,balance);
  last=d;
 }
 if(dates.length<2)return {averagePositive:null,maxExposure:Math.max(0,maxExposure),days:null,start:dates[0],end:dates[0],reason:'Se requieren al menos dos fechas de capital'};
 const start=new Date(dates[0]+'T00:00:00Z'),end=new Date(dates.at(-1)+'T00:00:00Z');
 const totalDays=Math.round((end-start)/86400000);
 if(!(totalDays>0))return {averagePositive:null,maxExposure:Math.max(0,maxExposure),days:null,start:dates[0],end:dates.at(-1),reason:'Periodo insuficiente'};
 return {averagePositive:weightedPositive/totalDays,maxExposure:Math.max(0,maxExposure),days:totalDays,start:dates[0],end:dates.at(-1),reason:null};
}

export function subtotalBreakdown2027(subtotal){
 if(nullable(subtotal)===null)return null;
 return moneyBreakdownFromSubtotal(Number(subtotal),IVA_RATE_2027);
}

export function financeTotals2027(finance={}){
 const f=normalizeFinance2027(finance);
 const ceiling=f.ceilingValue&&nullable(f.ceilingValue.subtotal)!==null
  ? subtotalBreakdown2027(f.ceilingValue.subtotal):null;
 const offer=f.offerValue&&nullable(f.offerValue.subtotal)!==null
  ? subtotalBreakdown2027(f.offerValue.subtotal):null;
 const contract=f.contractValue&&nullable(f.contractValue.subtotal)!==null
  ? subtotalBreakdown2027(f.contractValue.subtotal):null;
 // QA-02 / P-03: cobros/pagos estimados y reales e indirectos negativos quedan fuera del cálculo.
 const sum=(rows,key)=>rows.reduce((s,r)=>s+nonneg(r?.[key]),0);
 const estimatedCollections=sum(f.cashEvents.filter(x=>x.type==='cobro'),'estimatedSubtotal');
 const realCollections=sum(f.cashEvents.filter(x=>x.type==='cobro'&&x.realDate),'realSubtotal');
 const estimatedPayments=sum(f.cashEvents.filter(x=>x.type==='pago'),'estimatedSubtotal');
 const realPayments=sum(f.cashEvents.filter(x=>x.type==='pago'&&x.realDate),'realSubtotal');
 const indirectSubtotal=sum(f.indirectCosts,'subtotal');
 const inventorySubtotal=nonneg(f.inventoryHistoricalCost);
 const otherSubtotal=f.otherDisbursements.reduce((s,x)=>s+nonneg(x?.subtotal),0);
 const returnSubtotal=f.returnEvents.filter(x=>x.effectiveDate).reduce((s,x)=>s+nonneg(x?.subtotal),0);
 const returnCashoutSubtotal=f.returnEvents.filter(x=>x.effectiveDate).reduce((s,x)=>s+returnCashoutCost2027(nonneg(x.subtotal)).cost,0);
 const bondSubtotal=f.bondEvents.filter(x=>x.issuedDate).reduce((s,x)=>s+nonneg(x?.subtotal),0);
 const intercompanyCostSubtotal=f.intercompany.filter(x=>x.direction==='cost'&&x.realDate).reduce((s,x)=>s+nonneg(x?.subtotal),0);
 const intercompanyIncomeSubtotal=f.intercompany.filter(x=>x.direction==='income'&&x.realDate).reduce((s,x)=>s+nonneg(x?.subtotal),0);
 const financialCostReal=f.funding.reduce((s,x)=>s+nonneg(x?.financialCostReal),0);
 const capitalInvestedSubtotal=realPayments-realCollections+inventorySubtotal+otherSubtotal;
 const capitalExposedCurrentSubtotal=Math.max(0,capitalInvestedSubtotal);
 const capitalStats=datedCapitalStats2027(f);
 const realIncomeSubtotal=realCollections+intercompanyIncomeSubtotal;
 // QA-D1: inventario previo asignado se reconoce también como costo económico.
 const realProjectCostSubtotal=inventorySubtotal+returnSubtotal+returnCashoutSubtotal+bondSubtotal+indirectSubtotal+intercompanyCostSubtotal+financialCostReal;
 const realProfitBeforePO=realIncomeSubtotal-realProjectCostSubtotal;
 return {
  ceiling,
  offer,
  contract,
  estimatedCollections:subtotalBreakdown2027(estimatedCollections),
  realCollections:subtotalBreakdown2027(realCollections),
  estimatedPayments:subtotalBreakdown2027(estimatedPayments),
  realPayments:subtotalBreakdown2027(realPayments),
  indirectCosts:subtotalBreakdown2027(indirectSubtotal),
  inventoryHistoricalCost:subtotalBreakdown2027(inventorySubtotal),
  otherDisbursements:subtotalBreakdown2027(otherSubtotal),
  returns:subtotalBreakdown2027(returnSubtotal),
  returnCashoutCost:returnCashoutSubtotal>0?{subtotal:returnCashoutSubtotal,iva:0,total:returnCashoutSubtotal}:subtotalBreakdown2027(0),
  bonds:subtotalBreakdown2027(bondSubtotal),
  intercompanyCost:subtotalBreakdown2027(intercompanyCostSubtotal),
  intercompanyIncome:subtotalBreakdown2027(intercompanyIncomeSubtotal),
  financialCostReal,
  capitalInvestedSubtotal,
  capitalExposedCurrentSubtotal,
  capitalMaxExposureSubtotal:capitalStats.maxExposure,
  capitalAverageSubtotal:capitalStats.averagePositive,
  capitalAverageDays:capitalStats.days,
  capitalAverageStart:capitalStats.start,
  capitalAverageEnd:capitalStats.end,
  capitalAverageReason:capitalStats.reason,
  realIncomeSubtotal,
  realProjectCostSubtotal,
  realProfitBeforePO,
  accountsReceivableSubtotal:contract?Math.max(0,contract.subtotal-realCollections):null,
  scheduledPaymentBalanceSubtotal:Math.max(0,estimatedPayments-realPayments),
  accountsPayableSubtotal:Math.max(0,estimatedPayments-realPayments),
 };
}

export function validateFinance2027(finance={}){
 const f=normalizeFinance2027(finance),issues=[];
 const negative=(label,value)=>{ if(nullable(value)!==null&&Number(value)<0)issues.push(label+' no puede ser negativo'); };
 negative('Inventario histórico',f.inventoryHistoricalCost);
 if(nonneg(f.inventoryHistoricalCost)>0&&!f.inventoryAssignedDate)issues.push('Inventario histórico sin fecha de asignación');
 if(f.financialCloseConfirmed&&!f.financialCloseDate)issues.push('Cierre financiero confirmado sin fecha de cierre');
 for(const e of f.cashEvents){
  if(!['cobro','pago'].includes(e.type))issues.push('Evento de caja con tipo inválido');
  negative('Monto estimado de caja',e.estimatedSubtotal);
  negative('Monto real de caja',e.realSubtotal);
  if(e.realSubtotal!==null&&e.realSubtotal!==''&&!e.realDate)issues.push('Monto real sin fecha real');
  if(e.realDate&&(e.realSubtotal===null||e.realSubtotal===''))issues.push('Fecha real sin monto real');
 }
 for(const x of f.funding){
  negative('Principal de fondeo',x.principal);
  negative('Costo financiero real',x.financialCostReal);
  if(n(x.financialCostReal)>0&&!x.fundingSource)issues.push('Costo financiero real sin fuente de fondeo');
 }
 for(const x of f.indirectCosts)negative('Gasto indirecto',x.subtotal);
 for(const x of f.otherDisbursements)negative('Desembolso',x.subtotal);
 for(const x of f.returnEvents){
  negative('Retorno real',x.subtotal);
  if(n(x.subtotal)>0&&!x.effectiveDate)issues.push('Retorno real sin fecha efectiva');
 }
 for(const x of f.bondEvents){
  negative('Fianza real',x.subtotal);
  if(n(x.subtotal)>0&&!x.issuedDate)issues.push('Fianza real sin fecha de emisión');
 }
 for(const x of f.intercompany){
  negative('Importe intercompañía',x.subtotal);
  if(!['cost','income'].includes(x.direction))issues.push('Intercompañía con dirección inválida');
  if(n(x.subtotal)>0&&!x.realDate)issues.push('Intercompañía real sin fecha');
 }
 return {ok:issues.length===0,issues};
}
