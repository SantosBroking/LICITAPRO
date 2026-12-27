import {tasks,scheduleConflict,overrun,relevant,ruleState,forecast,compare,schedule,used,units,winner,lineLeft,pending,openAmount,delivered} from './model.js';

export function view(book,actor,staff,today,revision,history){
 const money=actor.finance_read;
 const safeRule=r=>({...r,files:r.files,waiting:r.waiting});
 const plans=book.plans.map(p=>{
  const orders=p.orders.map(o=>({
   id:o.id,folio:o.folio,qty:o.qty,supplier:o.supplier,arrival:o.arrival,left:pending(p,o),
   ...(money?{...o,balance:openAmount(p,o)}:{})
  }));
  const rules=relevant(book,p,today).map(safeRule);
  const deliveredQty=delivered(p);
  const plan={id:p.id,name:p.name,client:p.client,ref:p.ref,source:p.source,item:p.item,qty:p.qty,owner:p.owner,due:p.due,
   awarded:!!p.award,slots:p.slots,conflict:scheduleConflict(p),suggestion:schedule(book,p,today),orders,units:p.units,
   waiting:lineLeft(p),received:units(p).length,delivered:deliveredQty,rules,
   deliveries:p.deliveries.map(d=>money?d:{id:d.id,ref:d.ref,vins:d.vins,date:d.date,file:d.file})};
  if(money)Object.assign(plan,{overrun:overrun(p),costReviews:p.costReviews||[],options:p.options,terms:p.days,award:p.award,bids:compare(p,today),entries:p.entries,
   invoices:p.invoices.map(i=>({...i,balance:openAmount(p,i)})),budget:winner(p).budget,
   completed:!!p.award&&p.qty===deliveredQty&&p.deliveries.every(d=>d.invoice)&&[...p.orders,...p.invoices].every(r=>!openAmount(p,r))});
  return plan;
 });
 const responsible=t=>{
  const allowed=m=>m.active&&m.subject!==t.except&&(
   t.kind==='decision'?m.approver:
   ['purchase','finance'].includes(t.kind)?m.finance_write:
   t.kind==='review'||t.tab!=='Expediente'?m.admin:true);
  const m=staff.find(m=>m.subject===t.owner&&allowed(m))||staff.find(allowed);
  return {...t,owner:m?.subject||null};
 };
 return {today,revision,actor,people:staff.filter(m=>m.active).map(m=>({id:m.subject,name:m.label})),plans,
  rules:book.rules.filter(r=>!r.plan).map(r=>safeRule(ruleState(r,today))),
  tasks:tasks(book,today).map(responsible).filter(t=>actor.admin||t.owner===actor.subject)
    .filter(t=>money||!['finance','purchase','decision'].includes(t.kind)),
  calendar:book.calendar.map(c=>({...c,used:used(book,c.date)})).sort((a,b)=>a.date.localeCompare(b.date)),
  ...(money?{scenarios:book.scenarios,cash:forecast(book,today,{initial:0,delay:0,surge:0}),history}:{}),
 };
}
