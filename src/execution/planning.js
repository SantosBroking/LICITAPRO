import {h} from '../lib/core.js';
import {date,currency as cash,delta,btn,info,row,lines,panel,actions,field,select,num,mx,pdf,reason,when} from './controls.js';
import {calcCotizacion} from '../lib/calc.js';
import {projectSociety} from '../lib/navigation2027.js';
export function newPlan(c,project){
 const {data:d,edit}=c;
 const q=project?.cotizacion;
 const active=q?.partidas?.filter(r=>r.activo&&r.cantidad>0)||[];
 const single=active.length===1&&!q.soloEquipo&&!q.equipo?.some(r=>r.usar)&&!q.servicios?.some(r=>r.usar);
 const v=single?active[0]:null;
 const owner=d.people.find(u=>u.name===project?.responsable)?.id||d.actor.subject;
 edit('create','Preparar lote',[
  field('ref','Folio del plan',project?.folioProyecto),field('name','Nombre',project?.name),field('client','Cliente',project?.dependencia),
  field('item','Vehículo o modelo',v?[v.marca,v.modelo,v.version].filter(Boolean).join(' '):''),
  num('qty','Unidades',v?.cantidad),select('owner','Responsable',d.people.map(m=>[m.id,m.name]),owner),
  mx('cost','Costo por unidad con IVA',v?.costoMSMS),mx('price','Precio por unidad con IVA',v?(calcCotizacion(q).ventaTotal/v.cantidad).toFixed(2):''),
  when('due','Fecha límite de entrega','',d.today),num('days','Días naturales para cobrar',30,0,730)
 ],{extra:project?{source:project.id,sourceName:project.name,sourceFolio:project.folioProyecto}:undefined,
 note:(project?'Partimos de '+project.name+'. Verifica los valores propuestos. ':'')+'Un lote de vehículos iguales por plan. Importes en MXN. El plan conserva su propio presupuesto sin modificar la cotización ni autorizar compras.',plan:null,submit:'Crear plan'});
}
export function portfolio(c){
 const {data:d,go,projects}=c;
 const sources=projects.filter(p=>projectSociety(p)===d.actor.society&&!d.plans.some(i=>i.source?.id===p.id));
 return h('div',null,
  panel('Planes de '+d.actor.society,
   info('Cada plan sigue un lote desde la propuesta hasta el cobro. Los datos se guardan en la base de desarrollo y se comparten entre perfiles. Usa únicamente datos y archivos ficticios.'),
   d.actor.finance_write&&actions(btn('Nuevo plan',()=>newPlan(c),true)),
   !d.plans.length&&info('Todavía no hay lotes en esta sociedad.'),
   d.plans.slice().reverse().map(p=>row(p.id,lines(p.ref+' · '+p.name,p.client+' · '+p.item),lines(p.completed?'Conciliado':p.awarded?p.delivered+' de '+p.qty+' entregadas':'En evaluación',date(p.due)),btn('Abrir plan',()=>go(p.id,'Seguimiento'))))),
  d.actor.finance_write&&sources.length>0&&panel('Partir de un proyecto',info('Se propone el modelo, cantidad, costo y precio para una cotización simple. Las propuestas con partidas mixtas requieren delimitar el lote.'),
   sources.map(p=>row(p.id,lines(p.name,p.folioProyecto+' · '+(p.dependencia||'Cliente pendiente')),btn('Preparar lote',()=>newPlan(c,p))))));
}
export function offer(c){
 const {p,data:d,edit,download,go}=c;
 const a=d.actor;
 return h('div',null,
  panel('Comparar condiciones comerciales',
   info('MXN por lote. Costos y precios incluyen IVA. La utilidad antes de IVA excluye el impuesto. La proyección interna añade el 50 % del excedente de IVA. Solo se calcula el lote de vehículos, sin fianzas ni otros conceptos.'),
   p.options.map(o=>row(o.id,lines(o.name+(p.award?.option===o.id?' · Adjudicada':''),cash(o.cost)+' de costo y '+cash(o.price)+' de venta por unidad'),
    lines(cash(o.sale)+' de venta','Presupuesto '+cash(o.budget)),lines(cash(o.net)+' proyectados',cash(o.pretax)+' antes de IVA · '+cash(o.internalTax)+' de ajuste interno'))),
   !p.award&&a.finance_write&&btn('Comparar otra propuesta',()=>edit('variant','Nueva alternativa',[
    field('name','Nombre del escenario'),mx('cost','Costo unitario con IVA',p.options[0].cost/100),mx('price','Precio unitario con IVA',p.options[0].price/100)
   ],{note:'Se guarda como alternativa independiente. La cotización de origen permanece intacta.'}))),
  panel('Viabilidad y adjudicación',
   info(p.suggestion.left?'Faltan '+p.suggestion.left+' cupos en el calendario.':p.suggestion.late?p.suggestion.late+' unidades quedarían fuera de plazo.':'Hay capacidad en plazo para el lote.',!!(p.suggestion.left||p.suggestion.late)),
   actions(btn('Ver calendario',()=>go(p.id,'Capacidad')),
    p.award?download(p.award.file,'Adjudicación · '+p.award.ref):a.approver&&a.finance_write?
     btn('Registrar adjudicación',()=>edit('award','Registrar fallo recibido',[
      select('option','Condiciones adjudicadas',p.options.map(o=>[o.id,o.name+' · '+cash(o.sale)])),field('ref','Referencia contractual'),pdf
     ],{note:'Comprueba el fallo externo. Quedarán fijas las condiciones del lote. Se preparan tareas de compra y capacidad sin emitir órdenes ni aprobar ofertas.',submit:'Confirmar registro'}),true):
     info('El registro está reservado al aprobador designado.'))));
}
export function capacity(c){
 const {p,data:d,edit}=c;
 const fmt=slots=>slots.map(s=>date(s.date)+' × '+s.qty).join(' · ');
 return h('div',null,p&&panel('Carga del lote · '+p.qty+' unidades',
  p.slots.length>0&&lines('Reservado',fmt(p.slots)),
  p.conflict&&info('La reserva del '+date(p.conflict)+' precede a la llegada de unidades. Verifica la reposición o reprograma el lote.',true),
  p.waiting>0&&info('Los cupos para unidades sin orden son provisionales. El calendario se contrasta con cada fecha de llegada.'),
  !p.delivered&&info('Desde hoy, descontando los demás lotes. '+(fmt(p.suggestion.slots)||'Sin cupos')+' · Faltan '+p.suggestion.left+' · Fuera de plazo '+p.suggestion.late),
  !p.awarded&&info('Puedes analizar la capacidad antes del fallo. La reserva se habilita con la adjudicación.'),
  d.actor.admin&&p.awarded&&!p.delivered&&actions(
   btn(p.slots.length?'Reprogramar lote':'Reservar capacidad',()=>edit('reserve','Distribuir el lote',[when('from','Primer día posible',d.today,d.today),reason],
    {note:'Se ocupan los primeros cupos disponibles hasta completar el lote. Se rechaza la operación completa si no cabe antes del plazo.',submit:'Reservar'}),true),
   !!p.slots.length&&btn('Liberar cupos',()=>edit('release','Liberar cupos',[reason])))),
  panel('Cupos diarios de preparación · '+d.actor.society,
   info('Los planes de esta sociedad comparten capacidad. Un día sin definir tiene cero cupos.'),
   d.actor.admin&&btn('Definir capacidad',()=>edit('capacity','Capacidad del taller',[
    when('from','Desde',d.today,d.today),when('to','Hasta',d.today,d.today),num('limit','Unidades por día',1,0),reason],
    {plan:null,note:'El mismo límite se aplicará a todos los días naturales del intervalo, incluidos fines de semana. No se desplazan reservas existentes.'})),
   d.calendar.map(s=>row(s.date,lines(date(s.date),s.used+' reservadas de '+s.limit),
    lines((s.limit-s.used)+' libres',d.plans.filter(q=>q.slots.some(x=>x.date===s.date)).map(q=>q.ref).join(' · '))))));
}
export function sourcing(c){
 const {p,data:d,edit,download}=c;
 return h('div',null,panel('Comparativo de proveedores',
  info(p.qty+' solicitadas · '+p.waiting+' sin orden. Se compara el precio unitario puesto en destino con flete por orden. Solo se ordenan primero las propuestas vigentes que llegan en plazo.'),
  d.actor.finance_write&&p.waiting>0&&btn('Registrar propuesta',()=>edit('bid','Propuesta del proveedor',[
   field('supplier','Proveedor'),field('ref','Referencia de cotización'),num('limit','Unidades ofrecidas',p.waiting,1,p.qty),
   mx('price','Precio unitario con IVA'),mx('freight','Flete por orden con IVA',0,true),when('arrival','Fecha de llegada','',d.today),when('until','Válida hasta','',d.today)
  ],{note:'Importes en MXN. El flete se agrega una vez por orden. Registrar una propuesta no compromete recursos.'}),true),
  p.bids.map(b=>row(b.id,lines(b.supplier+' · '+b.ref,'Llega '+date(b.arrival)+' · vence '+date(b.until)),
   lines(b.qty?cash(b.per)+' por unidad':'Sin saldo',b.qty+' unidades · '+cash(b.total)+' en total'),
   lines(b.issue||'En plazo','Diferencia contra presupuesto '+delta(b.variance)),
   !b.issue&&p.awarded&&d.actor.signer&&d.actor.finance_write&&btn('Vincular OC firmada',()=>edit('order','Registrar OC firmada',[
    field('folio','Folio de la orden'),num('qty','Unidades',b.qty,1,b.qty),when('due','Vencimiento del pago','',d.today),reason,pdf],
    {extra:{bid:b.id},note:b.supplier+' · '+cash(b.price)+' por unidad + '+cash(b.freight)+' de flete por orden. Comprueba la orden externa. El registro reconoce la obligación sin emitir una firma ni transferir dinero.',submit:'Registrar obligación'}))))),
  panel('Órdenes y presupuesto',
   lines(cash(p.orders.reduce((n,o)=>n+o.amount,0))+' comprometidos','Presupuesto de compra '+cash(p.budget)),
   p.overrun>0&&info('Sobrecosto de unidades contratadas · '+cash(p.overrun),true),
   p.overrun>0&&p.costReviews.at(-1)?.orders!==p.orders.length&&d.actor.finance_write&&btn('Explicar desviación',()=>edit('costReview','Análisis de sobrecosto',[reason,field('measure','Medida de control')],{note:'Se registra la explicación. El presupuesto original permanece intacto y una nueva orden vuelve a evaluar la diferencia.'})),
   p.costReviews.map(v=>row(v.id,lines(cash(v.variance)+' · '+date(v.date),v.reason),lines('Medida de control',v.measure))),
   p.orders.map(o=>row(o.id,lines(o.folio+' · '+o.supplier,o.qty+' unidades · '+o.left+' pendientes'),lines(cash(o.amount),'Vence '+date(o.due)),download(o.file)))));
}
