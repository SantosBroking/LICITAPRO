import {check,required,overrun,integer,day,addDays,cents,code,find,sum,units,pending,openAmount,option,winner,compare,commitment,schedule,used,relevant,tasks,forecast} from './model.js';

const privileges={
 create:'finance_write',variant:'finance_write',award:'approver',capacity:'admin',reserve:'admin',release:'admin',
 costReview:'finance_write',bid:'finance_write',order:'signer',receive:'admin',return:'admin',deliver:'admin',
 rule:'admin',submit:'active',review:'admin',invoice:'finance_write',entry:'finance_write',
 promise:'finance_write',reverse:'finance_write',simulate:'finance_write',assign:'admin'
};
export function authorize(actor,action){
 check(Object.hasOwn(privileges,action),'Acción no reconocida.');
 check(actor?.active&&actor[privileges[action]]&&(!['order','award'].includes(action)||actor.finance_write),'Tu perfil no puede realizar esta operación.',403);
}
export function execute(book,cmd,ctx){
 const {actor:a,today,id,staff,file}=ctx;
 const {action:k,input:x}=cmd;
 authorize(a,k);
 const actor=a.subject;
 const p=cmd.plan?find(book.plans,cmd.plan):null;
 const member=subject=>{const m=staff.find(m=>m.subject===subject&&m.active);check(m,'Responsable sin acceso a esta sociedad.');return m;};
 const identities=[];
 const unique=(kind,value)=>identities.push([kind,value]);
 const original=()=>{check(file,'Adjunta el PDF original.');return {id,sha:file.sha};};
 const reason=()=>required(x.reason,360);
 const money=v=>cents(v);
 const planRequired=!['create','capacity','rule','review','submit','simulate'].includes(k);
 if(planRequired)check(p,'Selecciona un plan.');
 if(['order','reserve','release','receive','return','deliver','invoice','entry','reverse','promise'].includes(k))
  check(p.award,'Primero registra la adjudicación.');
 let detail;
 switch(k){
 case 'create':{
  check(!p&&book.plans.length<300,'Selecciona una operación nueva o revisa el límite de planes.');
  const qty=integer(x.qty),source=ctx.source;
  if(source)unique('source',source.id);
  const ref=code(x.ref);unique('plan-'+a.society,ref);
  const row={id,ref,name:required(x.name),client:required(x.client),item:required(x.item),
   qty,owner:member(x.owner).subject,due:day(x.due,today,'2198-12-31'),days:integer(x.days,0,730),source,
   options:[option(id,'Base',qty,money(x.cost),money(x.price))],
   slots:[],bids:[],orders:[],units:[],deliveries:[],invoices:[],entries:[]};
  book.plans.push(row);detail=structuredClone(row);break;
 }
 case 'variant':{
  check(!p.award,'La base adjudicada está congelada.');
  const name=required(x.name);
  check(!p.options.some(o=>o.name===name),'El nombre ya está en uso.');
  detail=option(id,name,p.qty,money(x.cost),money(x.price));p.options.push(detail);break;
 }
 case 'award':{
  check(!p.award,'Ya se registró la adjudicación.');
  const ref=code(x.ref);unique('contract-'+a.society,ref);
  detail=p.award={id,option:find(p.options,x.option).id,ref,actor,date:today,file:original()};
  break;
 }
 case 'capacity':{
  const from=day(x.from,today),to=day(x.to,from,addDays(from,90)),limit=integer(x.limit,0);
  detail={from,to,limit,reason:reason(),previous:[]};
  for(let d=from;d<=to;d=addDays(d,1)){
   check(limit>=used(book,d),'El cupo del '+d+' ya está reservado. Reprograma antes de reducirlo.');
   const row=book.calendar.find(r=>r.date===d);
   if(row){detail.previous.push({...row});row.limit=limit;}
   else book.calendar.push({date:d,limit});
  }
  break;
 }
 case 'reserve':{
  const from=day(x.from,today);
  const proposal=schedule(book,p,from);
  check(!p.deliveries.length,'Ya hay entregas. Se conserva el calendario.');
  check(!proposal.left,'Faltan '+proposal.left+' cupos. Amplía el calendario.');
  check(!proposal.late,'La capacidad termina después de la fecha pactada. Revisa el calendario.');
  detail={before:p.slots,slots:proposal.slots,from,reason:reason()};p.slots=proposal.slots;break;
 }
 case 'release':{
  check(p.slots.length&&!p.deliveries.length,'No hay reserva liberable.');
  detail={before:p.slots,reason:reason()};p.slots=[];break;
 }
 case 'bid':{
  const price=money(x.price),limit=integer(x.limit,1,p.qty);
  detail={id,supplier:required(x.supplier),price,freight:cents(x.freight,true),limit,arrival:day(x.arrival,today),until:day(x.until,today),ref:code(x.ref)};
  check(!p.bids.some(b=>b.ref===detail.ref&&b.supplier===detail.supplier),'Propuesta duplicada.');
  p.bids.push(detail);break;
 }
 case 'order':{
  const b=find(compare(p,today),x.bid);
  check(!b.issue,'La propuesta no es elegible. '+b.issue);
  const qty=integer(x.qty,1,b.qty),folio=code(x.folio);
  unique('order-'+a.society,folio);
  detail={id,bid:b.id,supplier:b.supplier,qty,folio,due:day(x.due,today),arrival:b.arrival,
   amount:commitment(b,qty),file:original(),reason:reason(),actor,date:today};
  p.orders.push(detail);break;
 }
 case 'costReview':{
  const variance=overrun(p);
  check(variance>0&&p.costReviews?.at(-1)?.orders!==p.orders.length,'No hay una desviación pendiente de explicar.');
  detail={id,actor,date:today,orders:p.orders.length,variance,reason:reason(),measure:required(x.measure,360)};
  (p.costReviews??=[]).push(detail);break;
 }
 case 'receive':{
  const o=find(p.orders,x.order);
  const vins=required(x.vins,24000).split(/[,; ]+/).filter(Boolean).map(code);
  check(vins.length&&vins.length<=pending(p,o),'Cantidad superior al saldo de la OC.');
  check(new Set(vins).size===vins.length&&vins.every(v=>/^[A-Z0-9-]{4,32}$/.test(v)),'VIN repetido o no válido.');
  const location=required(x.location),ref=code(x.ref);
  for(const vin of vins){
   unique('vin',vin);
   p.units.push({id:id+'-'+vin,vin,order:o.id,location,ref,date:today});
  }
  detail={order:o.id,vins,location,ref};break;
 }
 case 'return':{
  const u=find(units(p),x.unit);
  check(!u.delivery,'Una unidad entregada no se puede devolver al proveedor.');
  detail=u.returned={id,vin:u.vin,reason:reason(),ref:code(x.ref),date:today};
  break;
 }
 case 'rule':{
  const name=required(x.name),stage=x.stage;
  check(['Entrega','Factura'].includes(stage),'Etapa desconocida.');
  check(!book.rules.some(r=>r.plan===(p?.id||null)&&r.name.toLowerCase()===name.toLowerCase()&&stage===r.stage),'Ya existe el requisito.');
  detail={id,name,stage,plan:p?.id||null,files:[]};book.rules.push(detail);break;
 }
 case 'submit':{
  const r=find(book.rules,x.rule);
  check(r.plan===(p?.id||null),'Requisito de otro expediente.');
  detail={id,rule:r.id,by:actor,ref:code(x.ref),until:day(x.until,today),file:original(),date:today};
  r.files.push(detail);break;
 }
 case 'review':{
  const r=find(book.rules,x.rule),v=find(r.files,x.version);
  check(r.plan===(p?.id||null)&&!v.review,'Versión ya revisada o fuera del expediente.');
  check(v.by!==actor,'La evidencia debe revisarla otra persona.',403);
  check(['accept','reject'].includes(x.result),'Selecciona un resultado.');
  check(x.result!=='accept'||v.until>=today,'Evidencia vencida.');
  detail=v.review={id,rule:r.id,version:v.id,actor,accepted:x.result==='accept',reason:reason(),date:today};
  break;
 }
 case 'deliver':{
  check(p.slots.length,'Programa la capacidad antes de entregar.');
  const missing=relevant(book,p,today).find(r=>r.stage==='Entrega'&&!r.valid);
  check(!missing,'Falta validar '+missing?.name+'.');
  check(Array.isArray(x.units)&&x.units.length&&new Set(x.units).size===x.units.length,'Selecciona unidades distintas.');
  const selected=x.units.map(u=>find(units(p),u));
  check(selected.every(u=>!u.delivery),'Una unidad ya se entregó.');
  const booked=sum(p.slots.filter(s=>s.date<=today),s=>s.qty);
  check(booked>=sum(p.deliveries,d=>d.vins.length)+selected.length,'Las unidades superan los cupos programados hasta hoy.');
  const ref=code(x.ref);unique('delivery-'+a.society,ref);
  detail={id,ref,vins:selected.map(u=>u.vin),amount:winner(p).price*selected.length,file:original(),date:today};
  selected.forEach(u=>{u.delivery=id;});
  p.deliveries.push(detail);break;
 }
 case 'invoice':{
  const d=find(p.deliveries,x.delivery);
  check(!d.invoice,'Acta ya facturada.');
  const missing=relevant(book,p,today).find(r=>r.stage==='Factura'&&!r.valid);
  check(!missing,'Falta validar '+missing?.name+'.');
  const folio=code(x.folio),date=day(x.date,d.date,today);
  unique('invoice-'+a.society,folio);
  detail={id,folio,amount:d.amount,date,due:addDays(date,p.days),delivery:d.id,promises:[],file:original()};
  d.invoice=id;p.invoices.push(detail);break;
 }
 case 'promise':{
  const i=find(p.invoices,x.invoice);
  check(openAmount(p,i)>0,'Sin saldo pendiente.');
  detail={id,invoice:i.id,date:day(x.date,today),reason:reason(),balance:openAmount(p,i)};
  i.promises.push(detail);break;
 }
 case 'entry':{
  const incoming=p.invoices.some(i=>i.id===x.target);
  const target=find(incoming?p.invoices:p.orders,x.target),amount=money(x.amount);
  check(amount<=openAmount(p,target),'El importe excede el saldo pendiente.');
  const ref=code(x.ref);unique('bank-'+a.society,ref);
  detail={id,target:target.id,incoming,amount,date:day(x.date,target.date,today),ref};
  p.entries.push(detail);break;
 }
 case 'reverse':{
  const e=find(p.entries,x.entry);check(!e.reversed,'Movimiento ya contrarregistrado.');
  detail=e.reversed={id,entry:e.id,amount:e.amount,actor,date:today,reason:reason()};break;
 }
 case 'simulate':{
  const params={plan:p?.id||null,initial:cents(x.initial,true),delay:integer(x.delay,0,730),surge:integer(x.surge,0,300)};
  const base=forecast(book,today,{...params,delay:0,surge:0});
  check(base.rows.length,'Se necesita un plan adjudicado.');
  detail={id,name:required(x.name),asOf:today,params,base,stress:forecast(book,today,params)};
  book.scenarios.push(detail);break;
 }
 case 'assign':{
  const t=tasks(book,today).find(t=>t.key===x.key&&t.plan===p.id);
  check(t&&t.kind!=='decision','La tarea no está disponible para delegar.');
  const m=member(x.owner);
  check(m.subject!==t.except,'Quien presenta un documento no puede revisarlo.');
  check(!book.owners.some(o=>o.key===t.key&&o.owner===m.subject),'La persona ya es responsable.');
  if(t.kind==='finance'||t.kind==='purchase')check(a.finance_write&&m.finance_write,'Se requieren permisos económicos.',403);
  if(t.kind==='review'||['Capacidad','Almacén','Entrega'].includes(t.tab))check(m.admin,'Se necesita un administrador.');
  detail={key:t.key,owner:m.subject,previous:t.owner,reason:reason()};
  const prev=book.owners.find(o=>o.key===t.key);
  if(prev)Object.assign(prev,detail);else book.owners.push(detail);
  break;
 }
 }
 return {identities,detail};
}
