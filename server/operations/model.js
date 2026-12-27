import {businessDate} from '../../src/lib/business_dates.js';
import {calcCotizacion} from '../../src/lib/calc.js';
import {ocPriceV2} from '../../src/lib/oc_v2.js';

export class Refusal extends Error {
 constructor(message,status=422){ super(message);this.status=status; }
}
export function check(ok,message,status){if(!ok)throw new Refusal(message,status);}
export const required=(value,limit=140)=>{
 check(typeof value==='string'&&value.trim()&&value.trim().length<=limit&&!/[\x00-\x1f]/.test(value),'Dato obligatorio, inválido o demasiado largo.');
 return value.trim();
};
export const integer=(v,min=1,max=1000)=>{
 check(['string','number'].includes(typeof v)&&/^\d+$/.test(String(v))&&Number.isSafeInteger(+v)&&+v>=min&&+v<=max,'Se requiere un entero entre '+min+' y '+max+'.');return +v;
};
export function cents(v,zero=false){
 check(['number','string'].includes(typeof v)&&/^\d{1,9}(\.\d{1,2})?$/.test(String(v)),'Usa pesos positivos con máximo dos decimales.');
 const n=Math.round(Number(v)*100);
 check(n>0||zero,'El importe debe ser mayor que cero.');
 return n;
}
export function day(v,min='2000-01-01',max='2199-12-31'){
 check(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v===businessDate(v)&&v>=min&&v<=max,'Revisa la fecha. Debe estar entre '+min+' y '+max+'.');return v;
}
export const addDays=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
export const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
export const find=(rows,id)=>{const row=rows.find(x=>x.id===id);check(row,'La referencia no pertenece a esta operación.',404);return row;};
export const units=p=>p.units.filter(u=>!u.returned);
export const lineLeft=p=>p.qty-sum(p.orders,x=>x.qty);
export const pending=(p,o)=>o.qty-units(p).filter(u=>u.order===o.id).length;
export const delivered=p=>sum(p.deliveries,d=>d.vins.length);
export const openAmount=(p,r)=>r.amount-sum(p.entries.filter(e=>!e.reversed&&e.target===r.id),e=>e.amount);
export const winner=p=>find(p.options,p.award?.option||p.options[0].id);
export const code=s=>required(s,64).toUpperCase();
export const commitment=(bid,n)=>Math.round(ocPriceV2(bid.price/100,n,'incluye_iva').total*100)+bid.freight;

// Comparative model for a homogeneous vehicle lot, all prices in MXN incl. IVA.
// Feed fixed lot revenue through the existing quote engine, never mutate a quote.
export function option(id,name,qty,cost,price){
 const q={partidas:[{id:'P1',activo:true,cantidad:qty,costoMSMS:cost/100,modoPrecio:'Techo presupuestal',techo:price*qty/100}],
  ivaSelectivo:true,pctIvaUtil:.5,pctIvaSat:.5};
 const c=calcCotizacion(q);
 return {id,name,cost,price,sale:price*qty,budget:cost*qty,net:Math.round(c.utilNeta*100),
  pretax:Math.round(c.utilBruta*100),internalTax:Math.round(c.ivaAUtilidad*100)};
}
export const used=(book,date,except)=>sum(book.plans.filter(p=>p.id!==except),p=>sum(p.slots.filter(s=>s.date===date),s=>s.qty));
// Supplier promises consume workshop capacity only on or after arrival.
// For uncontracted units the schedule remains provisional.
const unavailable=(p,d)=>sum(p.orders.filter(o=>o.arrival>d),o=>pending(p,o));
export function scheduleConflict(p){
 let booked=0;
 for(const s of p.slots){
  booked+=s.qty;
  if(booked>p.qty-unavailable(p,s.date))return s.date;
 }
 return null;
}
export function schedule(book,p,start){
 let left=p.qty;
 const slots=[];
 for(const {date,limit} of book.calendar.filter(r=>r.date>=start).sort((a,b)=>a.date.localeCompare(b.date))){
  const qty=Math.min(left-unavailable(p,date),limit-used(book,date,p.id));
  if(qty>0){slots.push({date,qty});left-=qty;}
  if(!left)break;
 }
 return {slots,left,late:sum(slots.filter(s=>s.date>p.due),s=>s.qty)};
}
export function compare(p,today){
 const remaining=lineLeft(p);
 return p.bids.map(b=>{
  const qty=Math.min(remaining,b.limit-sum(p.orders.filter(o=>o.bid===b.id),o=>o.qty));
  const total=qty?commitment(b,qty):0;
  const issue=!qty?'Sin saldo':b.until<today?'Vencida':b.arrival<today?'Actualizar fecha':b.arrival>p.due?'Fuera de plazo':'';
  return {...b,qty,total,issue,per:qty?Math.round(total/qty):0,
   variance:total-winner(p).cost*qty};
 }).sort((a,b)=>Number(!!a.issue)-Number(!!b.issue)||a.per-b.per||a.arrival.localeCompare(b.arrival));
}
export function ruleState(r,today){
 const live=r.files.findLast(f=>f.review?.accepted&&f.until>=today);
 const waiting=r.files.filter(f=>!f.review);
 return {...r,valid:!!live,live,waiting,soon:!!live&&live.until<=addDays(today,14),
  status:live?'Vigente':waiting.length?'Por revisar':r.files.at(-1)?.review?.accepted?'Vencido':r.files.length?'Rechazado':'Falta evidencia'};
}
export const relevant=(book,p,today)=>book.rules.filter(r=>!r.plan||r.plan===p.id).map(r=>ruleState(r,today));
export const overrun=p=>sum(p.orders,o=>o.amount)-winner(p).cost*(p.qty-lineLeft(p));
export function tasks(book,today){
 const tasks=[];
 for(const p of book.plans){
  const add=(tab,key,title,due,kind='work',owner=p.owner,except=null)=>{
   const id=p.id+'/'+key,assigned=book.owners.find(o=>o.key===id);
   const person=assigned?.owner||owner;
   tasks.push({key:id,plan:p.id,name:p.name,title,tab,kind,except,owner:person,due,late:due<today,reason:assigned?.reason});
  };
  if(!p.award){add('Oferta','decision','Revisar escenarios y fallo',p.due,'decision',null);continue;}
  const finished=delivered(p)===p.qty;
  if(!finished){
   if(!p.slots.length)add('Capacidad','slots','Programar capacidad para '+p.qty+' unidades',p.due);
   else if(scheduleConflict(p)&&!p.deliveries.length)add('Capacidad','conflict','El taller espera unidades antes de la llegada prevista',scheduleConflict(p));
   else if(p.slots.at(-1).date>p.due)add('Capacidad','late','Reprogramar carga fuera de plazo',p.due);
   if(lineLeft(p)>0)add('Compras','buy',compare(p,today).some(x=>!x.issue)?'Revisar propuestas para '+lineLeft(p)+' unidades':'Solicitar precios para '+lineLeft(p)+' unidades',p.due,'purchase');
   for(const o of p.orders){
    if(pending(p,o))add('Almacén','receive/'+o.id,'Recibir '+pending(p,o)+' de '+o.folio,o.arrival);
    if(p.units.some(u=>u.order===o.id&&u.returned)&&pending(p,o))add('Almacén','exchange/'+o.id,'Reclamar reposición de '+o.folio,o.arrival);
   }
   const available=units(p).filter(u=>!u.delivery).length;
   if(available)add('Entrega','send','Preparar entrega de '+available+' unidades',p.due);
  }
  const variance=overrun(p);
  if(variance>0&&p.costReviews?.at(-1)?.orders!==p.orders.length)
   add('Compras','variance','Explicar desviación del presupuesto',p.orders.at(-1).date,'finance');
  for(const r of relevant(book,p,today)){
   if(r.stage==='Entrega'?finished:p.invoices.length&&p.deliveries.every(d=>d.invoice)&&finished)continue;
   if(!r.valid||r.soon||r.waiting.length)add('Expediente','doc/'+r.id,(r.waiting.length?'Revisar ':r.live?'Renovar ':'Completar ')+r.name,r.live?.until||p.due,r.waiting.length?'review':'work',p.owner,r.waiting[0]?.by);
  }
  for(const d of p.deliveries)if(!d.invoice)add('Cobranza','bill/'+d.id,'Preparar factura de '+d.ref,d.date,'finance');
  for(const i of p.invoices)if(openAmount(p,i)){
   const promise=i.promises.at(-1);
   add('Cobranza','collect/'+i.id,(promise?(promise.date<today?'Promesa vencida · ':'Verificar promesa · '):'Dar seguimiento a ')+i.folio,promise?.date||i.due,'finance');
  }
  for(const o of p.orders)if(openAmount(p,o))add('Cobranza','pay/'+o.id,'Revisar obligación de '+o.folio,o.due,'finance');
 }
 return tasks.sort((a,b)=>a.due.localeCompare(b.due));
}

// Opening cash is a point-in-time amount. Actual transactions reduce remaining
// balances and never get counted a second time in the forward timeline.
export function forecast(book,today,{initial,delay,surge,plan}){
 const flows=[],rows=[];
 const push=(date,amount,label,p,estimated=false)=>{
  if(!amount)return;
  const shifted=amount>0?addDays(date,delay):date;
  flows.push({date:shifted<today?today:shifted,original:date,amount,label,plan:p.name,estimated});
 };
 for(const p of book.plans.filter(p=>p.award&&(!plan||p.id===plan))){
  const base=winner(p);
  const eta=[today,p.due,p.slots.at(-1)?.date||'',...p.orders.filter(o=>pending(p,o)>0).map(o=>o.arrival)].sort().at(-1);
  const committed=sum(p.orders,o=>o.amount),remaining=Math.round(lineLeft(p)*base.cost*(100+surge)/100);
  for(const o of p.orders)push(o.due,-openAmount(p,o),'OC '+o.folio,p);
  for(const i of p.invoices)push(i.promises.at(-1)?.date||i.due,openAmount(p,i),'Factura '+i.folio,p);
  for(const d of p.deliveries)if(!d.invoice)push(addDays(d.date,p.days),d.amount,'Sin facturar · '+d.ref,p,true);
  push(addDays(eta,p.days),(p.qty-delivered(p))*base.price,'Sin entregar',p,true);
  push(today,-remaining,'Compra pendiente',p,true);
  rows.push({id:p.id,name:p.name,budget:base.budget,committed,remaining,variance:committed+remaining-base.budget,
   actualIn:sum(p.entries.filter(e=>!e.reversed&&e.incoming),e=>e.amount),
   actualOut:sum(p.entries.filter(e=>!e.reversed&&!e.incoming),e=>e.amount)});
 }
 let balance=initial,minimum=initial,peak=null;
 flows.sort((a,b)=>a.date.localeCompare(b.date)||a.amount-b.amount);
 for(const f of flows){
  balance+=f.amount; check(Number.isSafeInteger(balance),'La suma supera el límite de cálculo.');
  f.balance=balance;
  if(balance<minimum){minimum=balance;peak=f.date;}
 }
 return {rows,flows,need:Math.max(0,-minimum),peak,closing:balance};
}
