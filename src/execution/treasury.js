import {h} from '../lib/core.js';
import {date,currency as cash,delta,btn,info,row,lines,panel,actions,field,select,num,mx,reason} from './controls.js';
export const names={costReview:'Desviación documentada',create:'Plan creado',variant:'Escenario comercial',award:'Adjudicación registrada',capacity:'Capacidad definida',reserve:'Reserva de capacidad',release:'Liberación de cupos',bid:'Cotización recibida',order:'OC registrada',receive:'Ingreso de unidades',return:'Devolución',deliver:'Entrega',rule:'Requisito agregado',submit:'Evidencia presentada',review:'Revisión documental',invoice:'Factura registrada',entry:'Movimiento bancario',reverse:'Contrarregistro',promise:'Promesa de pago',simulate:'Escenario de caja',assign:'Cambio de responsable'};
export function queue(c){
 const {data:d,p,person,go,edit}=c;
 const tasks=d.tasks.filter(t=>!p||t.plan===p.id);
 return panel(p?'Próximas acciones':'Seguimiento de '+d.actor.society,
  info('Cada acción se resuelve al registrar el hecho correspondiente. Las fechas se calculan al consultar los planes. Las decisiones reservadas no se delegan.'),
  !tasks.length&&info('Sin pendientes visibles para tu perfil.'),
  tasks.map(t=>row(t.key,lines(t.title,t.name),lines(person(t.owner),h('span',{className:t.late?'ex-overdue':''},(t.late?'Atrasada · ':'')+date(t.due))),
   btn('Ir a '+t.tab.toLowerCase(),()=>go(t.plan,t.tab)),
   d.actor.admin&&t.kind!=='decision'&&btn('Delegar',()=>edit('assign','Delegar tarea',[select('owner','Nuevo responsable',d.people.filter(m=>m.id!==t.owner).map(m=>[m.id,m.name])),reason],
    {plan:t.plan,extra:{key:t.key},note:t.title+'. Se mantienen los permisos del destinatario.'})))));
}
export function history(c){
 const {p,data:d,person}=c;
 return panel('Bitácora de operaciones','Últimos 150 cambios de la sociedad, filtrados por el plan elegido.',
  d.history.filter(e=>!p||e.plan===p.id).map(e=>h('details',{key:e.id},h('summary',null,'#'+e.revision+' · '+names[e.action]+' · '+person(e.actor)+' · '+new Date(e.at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})),
   info('Importes almacenados en centavos. Las huellas SHA-256 identifican los archivos originales.'),
   h('pre',null,JSON.stringify(e.detail,null,2)))));
}
function timeline(s){
 return h('div',null,row('summary',lines(cash(s.need),'Financiamiento adicional máximo'),lines(s.peak?date(s.peak):'Sin déficit','Fecha crítica'),lines(cash(s.closing),'Saldo al final')),
  s.flows.map((f,i)=>row(i,lines(date(f.date),f.date!==f.original?'Fecha original '+date(f.original):''),lines(f.label+' · '+f.plan,f.estimated?'Estimación':'Obligación o factura'),lines(delta(f.amount),'Saldo '+cash(f.balance)))));
}
export function treasury(c){
 const {p,data:d,edit}=c;
 const scenarios=d.scenarios.filter(s=>s.params.plan===(p?.id||null)).slice().reverse();
 const current=d.cash.rows.filter(r=>!p||p.id===r.id);
 return h('div',null,
  panel('Presupuesto frente a compras · MXN con IVA',
   info('Solo planes adjudicados. El costo estimado suma las órdenes registradas y las unidades sin orden al costo del presupuesto.'),
   !current.length&&info('Aún no hay adjudicaciones para esta selección.'),
   current.map(r=>row(r.id,lines(r.name,'Presupuesto '+cash(r.budget)),lines(cash(r.committed)+' en OC',cash(r.remaining)+' por contratar'),lines(delta(r.variance),'Desviación prevista'),lines(cash(r.actualIn)+' cobrados',cash(r.actualOut)+' pagados')))),
  !p&&panel('Caja actual sin saldo inicial',timeline(d.cash)),
  panel('Prueba de liquidez · '+(p?.name||d.actor.society),
   info('Parte del efectivo disponible hoy, después de los movimientos ya realizados. Los egresos del día preceden a los ingresos. Las compras sin OC se estiman hoy. Se consideran el calendario, las llegadas, la fecha pactada y los días de crédito. Los vencidos se trasladan a hoy.'),
   info('La demora desplaza los cobros abiertos. El sobrecosto afecta solo a unidades sin contratar. Es una simulación del lote, sin efectos fiscales ni movimientos de dinero.'),
   d.actor.finance_write&&!!current.length&&btn('Simular caja',()=>edit('simulate','Proyectar necesidades de efectivo',[
    field('name','Nombre del escenario'),mx('initial','Efectivo disponible hoy',0,true),num('delay','Retraso en cobros, días',15,0,730),num('surge','Sobrecosto en compras pendientes, %',0,0,300)
   ],{note:'El escenario conserva una copia del cálculo de hoy y no altera compromisos.',submit:'Calcular y conservar'}),true),
   scenarios.map((s,i)=>h('details',{key:s.id,open:i===0},
    h('summary',null,s.name+' · '+date(s.asOf)+' · Déficit '+cash(s.base.need)+' → '+cash(s.stress.need)),
    info('Inicial '+cash(s.params.initial)+' · Demora '+s.params.delay+' días · Sobrecosto '+s.params.surge+' %'),
    h('h4',null,'Con demora y sobrecosto'),timeline(s.stress),h('h4',null,'Condiciones de referencia'),timeline(s.base)))));
}
