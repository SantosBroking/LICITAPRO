import {h} from '../lib/core.js';
import {date,currency as cash,btn,info,row,lines,panel,actions,field,select,mx,pdf,reason,when} from './controls.js';

export function inventory(c){
 const {p,edit,data:d,go}=c;
 const plans=p?[p]:d.plans;
 const orders=plans.flatMap(plan=>plan.orders.map(o=>({plan,o})));
 const units=plans.flatMap(plan=>plan.units.map(u=>({plan,u})));
 return h('div',null,panel('Recepciones pendientes',
  info('Cada VIN se identifica una sola vez. La devolución conserva el registro y vuelve a abrir el faltante para reposición.'),
  !orders.some(({o})=>o.left)&&info('No hay unidades por recibir.'),
  orders.filter(({o})=>o.left).map(({o,plan})=>row(o.id,lines(o.folio+' · '+plan.ref,plan.item+' · '+o.supplier),lines(o.left+' por recibir de '+o.qty,date(o.arrival)),
   d.actor.admin&&btn('Recibir unidades',()=>edit('receive','Ingreso de unidades',[
    field('vins','VIN separados por coma'),field('location','Ubicación'),field('ref','Referencia de recepción')],
    {plan:plan.id,extra:{order:o.id},note:'Se asignarán al lote '+plan.ref+'. Máximo '+o.left+' unidades. Si un VIN ya existe no se registra ninguno.',submit:'Registrar ingreso'}),true)))),
  panel('Unidades y trazabilidad',
   !units.length&&info('Todavía no se han recibido unidades.'),
   units.map(({plan,u})=>row(u.id,lines(u.vin+' · '+plan.ref,plan.item+' · '+u.ref+' · '+date(u.date)),
    lines(u.returned?'Devuelta':u.delivery?'Entregada':'Asignada',u.returned?u.returned.reason:u.delivery?plan.deliveries.find(x=>x.id===u.delivery)?.ref:u.location),
    d.actor.admin&&!u.returned&&!u.delivery&&btn('Devolver',()=>edit('return','Devolver '+u.vin,[field('ref','Referencia de devolución'),reason],
     {plan:plan.id,extra:{unit:u.id},note:'Se solicita reposición. La obligación original no cambia.',submit:'Registrar devolución'})),
    !p&&btn('Abrir lote',()=>go(plan.id,'Almacén'))))));
}
export function dossier(c){
 const {p,data:d,edit,person,download}=c;
 const rules=p?p.rules:d.rules;
 return panel(p?'Requisitos del lote y de la sociedad':'Requisitos comunes de '+d.actor.society,
  info('Una regla común se aplica a los lotes de esta sociedad. Se requiere revisión de otra persona. Una renovación pendiente no reemplaza la última versión vigente. Son controles internos sin dictamen jurídico.'),
  d.actor.admin&&btn('Agregar requisito',()=>edit('rule','Nuevo requisito',[
   field('name','Documento requerido'),select('stage','Exigir antes de',[['Entrega','Entregar'],['Factura','Registrar factura']])],
   {note:p?'Se aplicará a las próximas operaciones de este lote.':'Se aplicará a las próximas operaciones de todos los lotes de '+d.actor.society+'.'})),
  !rules.length&&info('Sin requisitos adicionales. Los originales de adjudicación, OC, acta y factura se exigen por separado.'),
  rules.map(r=>h('div',{className:'ex-group',key:r.id},
   row('rule',lines(r.name,r.stage+' · '+(r.plan?'Específico del lote':'Común a la sociedad')),
    lines(r.status,r.live?(r.soon?'Renovar antes del ':'Vence el ')+date(r.live.until):'Sin versión validada'),
    btn(r.files.length?'Cargar versión':'Cargar evidencia',()=>edit('submit','Evidencia · '+r.name,[
     field('ref','Referencia del documento'),when('until','Válido hasta','',d.today),pdf],
     {plan:r.plan,extra:{rule:r.id},note:'El PDF se conserva con su huella SHA-256. Una persona diferente debe revisarlo.'}))),
   r.files.slice().reverse().map(f=>row(f.id,lines(f.ref+' · '+person(f.by),'Hasta '+date(f.until)),
    lines(f.review?(f.review.accepted?'Aceptada':'Rechazada')+' por '+person(f.review.actor):'En revisión',f.review?.reason||'Pendiente de segunda persona'),
    download(f.file),!f.review&&d.actor.admin&&f.by!==d.actor.subject&&btn('Revisar evidencia',()=>edit('review','Revisar '+f.ref,[
     select('result','Resultado',[['','Elegir'],['reject','Rechazar'],['accept','Aceptar']]),reason],
     {plan:r.plan,extra:{rule:r.id,version:f.id},note:'Verifica el original y la vigencia. Tu decisión quedará en la bitácora.'})))))));
}
export function delivery(c){
 const {p,data:d,edit,go,download}=c;
 const units=p.units.filter(u=>!u.returned&&!u.delivery),missing=p.rules.filter(r=>r.stage==='Entrega'&&!r.valid);
 return panel('Entrega por acta',
  info(p.delivered+' de '+p.qty+' entregadas · '+units.length+' disponibles · '+(p.qty-p.received)+' sin recibir'),
  !p.slots.length&&actions(info('Falta programar el lote.',true),btn('Ir a capacidad',()=>go(p.id,'Capacidad'))),
  missing.length>0&&actions(info('Falta validar '+missing.map(r=>r.name).join(', ')+'.',true),btn('Resolver requisitos',()=>go(p.id,'Expediente'))),
  d.actor.admin&&units.length>0&&p.slots.length>0&&!missing.length&&btn('Registrar entrega',()=>edit('deliver','Entrega al cliente',[
   field('ref','Folio del acta'),field('units','VIN incluidos','','multi',{options:units.map(u=>[u.id,u.vin+' · '+u.location])}),pdf],
   {note:'Selecciona únicamente las unidades del acta. Su importe quedará listo para facturación.',submit:'Confirmar entrega'}),true),
  p.deliveries.map(x=>row(x.id,lines(x.ref+' · '+date(x.date),x.vins.join(', ')),
   d.actor.finance_read&&lines(cash(x.amount),x.invoice?'Facturada':'Pendiente de facturar'),download(x.file,'Acta PDF'))));
}
export function collection(c){
 const {p,data:d,edit,download}=c;
 const write=d.actor.finance_write;
 const blocking=p.rules.filter(r=>r.stage==='Factura'&&!r.valid);
 const pending=p.deliveries.filter(x=>!x.invoice);
 const move=(r,incoming)=>btn(incoming?'Registrar cobro':'Registrar pago',()=>edit('entry',incoming?'Cobro recibido':'Pago realizado',[
  field('ref','Referencia bancaria única'),when('date','Fecha del movimiento',d.today,r.date,d.today),mx('amount','Importe real con IVA',r.balance/100)
 ],{extra:{target:r.id},note:r.folio+' · Saldo '+cash(r.balance)+'. Solo registra movimientos bancarios ya realizados. La aplicación no transfiere dinero.'}));
 return h('div',null,panel('Actas para facturar',
  info('Registra facturas emitidas externamente por el total de un acta. El vencimiento se calcula a '+p.terms+' días naturales.'),
  !!blocking.length&&info('Expediente pendiente de validar · '+blocking.map(r=>r.name).join(', '),true),
  !pending.length&&info('Sin actas pendientes.'),
  pending.map(x=>row(x.id,lines(x.ref+' · '+x.vins.length+' unidades',x.vins.join(', ')),lines(cash(x.amount),date(x.date)),
   write&&!blocking.length&&btn('Registrar factura',()=>edit('invoice','Factura emitida',[
    field('folio','Folio de factura'),when('date','Fecha de emisión',d.today,x.date,d.today),pdf
   ],{extra:{delivery:x.id},note:'Acta '+x.ref+' · '+cash(x.amount)+' con IVA. El registro inicia el seguimiento de cobranza.'}),true)))),
  panel('Cobranza · '+cash(p.invoices.reduce((n,i)=>n+i.balance,0))+' por cobrar',
   p.invoices.map(i=>h('div',{key:i.id,className:'ex-group'},
    row('status',lines(i.folio+' · '+cash(i.amount),'Vencimiento '+date(i.due)),lines(cash(i.balance),i.balance?(i.due<d.today?'Vencida':'Saldo pendiente'):'Cobrada'),download(i.file)),
    i.promises.map(v=>info('Promesa al '+date(v.date)+' por '+cash(v.balance)+' · '+v.reason)),
    write&&i.balance>0&&actions(move(i,true),btn('Registrar promesa',()=>edit('promise','Compromiso del cliente',[when('date','Fecha prometida','',d.today),reason],
     {extra:{invoice:i.id},note:'Se ajusta la fecha esperada de cobro. La fecha contractual y los compromisos anteriores se conservan.'})))))),
  panel('Pagos a proveedores · '+cash(p.orders.reduce((n,i)=>n+i.balance,0))+' pendientes',
   p.orders.map(o=>row(o.id,lines(o.folio+' · '+o.supplier,'Vence '+date(o.due)),lines(cash(o.balance),'de '+cash(o.amount)),write&&o.balance>0&&move(o,false)))),
  panel('Movimientos conciliados',p.entries.slice().reverse().map(e=>row(e.id,lines(e.ref+' · '+date(e.date),[...p.invoices,...p.orders].find(r=>r.id===e.target)?.folio),
   lines((e.incoming?'+':'−')+cash(e.amount),e.reversed?'Corregido · '+e.reversed.reason:e.incoming?'Cobro recibido':'Pago registrado'),
   write&&!e.reversed&&btn('Contrarregistrar',()=>edit('reverse','Corregir '+e.ref,[reason],{extra:{entry:e.id},note:'Reabre el saldo y conserva el asiento original. No revierte una transferencia bancaria.'}))))));
}
