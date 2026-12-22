// LP-2027-DEV-008 — superficie Economía DF-004, solo lectura.
// BillingTab y Flujo se alojan debajo sin modificación.
import {h} from '../lib/core.js';
import {fmt} from '../lib/utils.js';
import {getProjectEconomics2027,economicsExecutive2027} from '../lib/economics2027.js';
import FinanceEditor2027 from './FinanceEditor2027.js';

const labelMap={
 techo:'Techo / presupuesto (referencia)',ventaProyectada:'Precio de venta / oferta',ventaContratada:'Monto adjudicado / contratado',
 costosPresupuestados:'Costos presupuestados',costosComprometidos:'Costos comprometidos',
 costosReales:'Costos económicos reconocidos',margenProyectado:'Margen proyectado',
 margenReconocido:'Margen reconocido a la fecha',margenFinal:'Margen final',facturacion:'Facturación',
 cobranza:'Cobranza',cuentasPorCobrar:'Cuentas por cobrar',
 saldoPagosProgramados:'Saldo de pagos programados',cuentasPorPagar:'Cuentas por pagar',capital:'Capital expuesto actual',capitalMaximo:'Capital máximo expuesto',
 resultadoReconocido:'Resultado reconocido a la fecha',utilidadFinal:'Utilidad final',rentabilidadCapital:'ROIC',rentabilidadCapitalAnualizada:'ROIC anualizado',flujo:'Flujo'
};
const layerNames={A:'A. Presupuestada',B:'B. Comprometida',C:'C. Real',D:'D. Tesorería',E:'E. Capital y financiamiento'};

const ratioNames=new Set(['margenProyectado','margenActualizado','rentabilidadCapital','rentabilidadCapitalAnualizada','margen_proyectado','margen_neto_proyectado','margen_actualizado','margen_final','rentabilidad_capital','rentabilidad_capital_anualizada']);
function display(item,name){
 if(!item||item.value===null||item.value===undefined) return 'No disponible'+(item?.note?' — '+item.note:'');
 if(typeof item.value==='number') return ratioNames.has(name)?(item.value*100).toFixed(1)+'%':fmt(item.value);
 return String(item.value);
}
const amount=v=>v==null?'Por confirmar':fmt(v);
function Breakdown({item}){
 const b=item?.breakdown;
 if(!b)return null;
 return h('div',{style:{fontSize:11.5,color:'var(--t2)',marginTop:8,lineHeight:1.6}},
  h('div',null,'Subtotal: ',fmt(b.subtotal)),
  h('div',null,'IVA: ',fmt(b.iva)),
  h('div',null,'Total: ',fmt(b.total))
 );
}
function Metric({name,item}){
 return h('div',{className:'card',style:{padding:16,minWidth:0}},
  h('div',{style:{fontSize:12,color:'var(--t2)',fontWeight:600,marginBottom:6}},labelMap[name]||name),
  h('div',{style:{fontSize:18,fontWeight:750,lineHeight:1.35,overflowWrap:'anywhere',color:'var(--t1)'}},display(item,name)),
  h(Breakdown,{item}),
  h('div',{style:{fontSize:10.5,color:'var(--t2)',marginTop:7}},'Fuente: '+(item?.source||'No disponible')),
  item?.asOf&&h('div',{style:{fontSize:10.5,color:'var(--t2)',marginTop:3}},'Fecha: '+item.asOf)
 );
}
function LayerLine({name,item}){
 if(name==='ordenes')return null;
 return h('div',{style:{display:'grid',gridTemplateColumns:'minmax(180px,.9fr) minmax(260px,1.3fr)',gap:18,padding:'12px 0',borderTop:'1px solid var(--b2)',fontSize:12}},
  h('div',{style:{fontWeight:700,fontSize:12.5,color:'var(--t1)'}},name.replaceAll('_',' ')),
  h('div',{style:{fontSize:13.5,fontWeight:600,color:'var(--t1)'}},display(item,name),h(Breakdown,{item}),h('div',{style:{color:'var(--t2)',fontSize:10.5,marginTop:4}},'Fuente: '+(item?.source||'—')))
 );
}

export default function Economics2027({project,vehicles=[],user,onUpdate}){
 const econ=getProjectEconomics2027(project,{vehicles},user);
 if(!econ)return null;
 const executive=economicsExecutive2027(econ);
 return h('div',{style:{marginBottom:14}},
  h(FinanceEditor2027,{project,user,onUpdate}),
  h('div',{className:'card',style:{marginBottom:14,padding:18}},
   h('div',{style:{fontSize:20,fontWeight:800}},'Economía del proyecto'),
   h('div',{style:{fontSize:12,color:'var(--amber)',fontWeight:700,marginTop:6}},econ.labels[0]),
   h('div',{style:{fontSize:12,color:'var(--t2)',fontWeight:600,marginTop:4}},econ.labels[1]),
   econ.labels[2]&&h('div',{style:{fontSize:12,color:'var(--amber)',fontWeight:700,marginTop:4}},econ.labels[2])
  ),
  h('div',{className:'grid-4',style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:12,marginBottom:16}},
   Object.entries(executive).map(([name,item])=>h(Metric,{key:name,name,item}))
  ),
  ['A','B','C','D','E'].map(k=>h('div',{key:k,className:'card',style:{marginBottom:14,padding:18}},
   h('div',{style:{fontSize:16,fontWeight:800,marginBottom:10}},layerNames[k]),
   k==='B'&&econ.B.ordenes?.length>0&&h('div',{style:{marginBottom:7}},
     econ.B.ordenes.map(oc=>h('div',{key:oc.id||oc.folio,style:{fontSize:10,padding:'6px 0',borderTop:'1px solid var(--b2)'}},
       h('strong',{style:{fontSize:12.5}},oc.folio||oc.id||'OC'),' · Base IVA: ',oc.baseIva,
       h('div',{style:{color:'var(--t2)',fontSize:11.5,marginTop:5}},(oc.committed?'Compromiso vigente':'No contabilizada')+' · Subtotal '+amount(oc.subtotal)+' · IVA '+amount(oc.iva)+' · Total '+amount(oc.total)),
       oc.lines.map((ln,i)=>h('div',{key:i,style:{color:'var(--t2)',fontSize:11,marginTop:4}},ln.concept+' · Cant. '+(ln.cantidad??'No disponible')+' · Precio capturado '+amount(ln.precioUnit)+' ('+(ln.ivaBasis==='incluye_iva'?'IVA incluido':ln.ivaBasis==='mas_iva'?'+ IVA':'IVA por confirmar')+') · Subtotal '+amount(ln.subtotal)+' · IVA '+amount(ln.iva)+' · Total '+amount(ln.total)))
     ))
   ),
   Object.entries(econ[k]).map(([name,item])=>h(LayerLine,{key:name,name,item}))
  )),
  h('div',{className:'card',style:{fontSize:12,color:'var(--t2)',lineHeight:1.6,padding:16}},
   'Economía muestra utilidad económica y flujo por separado. Una OC reconoce costo según P03-06, pero no equivale a pago; una factura no equivale a cobro y un estado “Cobrada” sin monto/fecha no se interpreta como cobranza real.'
  )
 );
}
