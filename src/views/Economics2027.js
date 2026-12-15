// LP-2027-DEV-008 — superficie Economía DF-004, solo lectura.
// BillingTab y Flujo se alojan debajo sin modificación.
import {h} from '../lib/core.js';
import {fmt} from '../lib/utils.js';
import {getProjectEconomics2027,economicsExecutive2027} from '../lib/economics2027.js';
import FinanceEditor2027 from './FinanceEditor2027.js';

const labelMap={
 techo:'Techo / presupuesto (referencia)',ventaProyectada:'Precio de venta / oferta',ventaContratada:'Monto adjudicado / contratado',
 costosPresupuestados:'Costos presupuestados',costosComprometidos:'Costos comprometidos',
 costosReales:'Costos reales',margenProyectado:'Margen proyectado',
 margenActualizado:'Margen actualizado',facturacion:'Facturación',
 cobranza:'Cobranza',cuentasPorCobrar:'Cuentas por cobrar',
 cuentasPorPagar:'Cuentas por pagar',capital:'Capital',
 utilidadReal:'Utilidad real',rentabilidadCapital:'ROIC',rentabilidadCapitalAnualizada:'ROIC anualizado',flujo:'Flujo'
};
const layerNames={A:'A. Presupuestada',B:'B. Comprometida',C:'C. Real',D:'D. Tesorería',E:'E. Capital y financiamiento'};

const ratioNames=new Set(['margenProyectado','margenActualizado','rentabilidadCapital','rentabilidadCapitalAnualizada','margen_proyectado','margen_neto_proyectado','margen_actualizado','rentabilidad_capital','rentabilidad_capital_anualizada']);
function display(item,name){
 if(!item||item.value===null||item.value===undefined) return 'No disponible'+(item?.note?' — '+item.note:'');
 if(typeof item.value==='number') return ratioNames.has(name)?(item.value*100).toFixed(1)+'%':fmt(item.value);
 return String(item.value);
}
function Breakdown({item}){
 const b=item?.breakdown;
 if(!b)return null;
 return h('div',{style:{fontSize:9.5,color:'var(--t2)',marginTop:6,lineHeight:1.5}},
  h('div',null,'Subtotal: ',fmt(b.subtotal)),
  h('div',null,'IVA: ',fmt(b.iva)),
  h('div',null,'Total: ',fmt(b.total))
 );
}
function Metric({name,item}){
 return h('div',{className:'card',style:{padding:11,minWidth:0}},
  h('div',{style:{fontSize:9.5,color:'var(--t3)',marginBottom:4}},labelMap[name]||name),
  h('div',{style:{fontSize:12,fontWeight:700,lineHeight:1.4,overflowWrap:'anywhere'}},display(item,name)),
  h(Breakdown,{item}),
  h('div',{style:{fontSize:9,color:'var(--t3)',marginTop:5}},'Fuente: '+(item?.source||'No disponible')),
  item?.asOf&&h('div',{style:{fontSize:9,color:'var(--t3)',marginTop:2}},'Fecha: '+item.asOf)
 );
}
function LayerLine({name,item}){
 if(name==='ordenes')return null;
 return h('div',{style:{display:'grid',gridTemplateColumns:'minmax(120px,.8fr) minmax(140px,1fr)',gap:8,padding:'7px 0',borderTop:'1px solid var(--b2)',fontSize:10}},
  h('div',{style:{fontWeight:600}},name.replaceAll('_',' ')),
  h('div',null,display(item,name),h(Breakdown,{item}),h('div',{style:{color:'var(--t3)',marginTop:2}},'Fuente: '+(item?.source||'—')))
 );
}

export default function Economics2027({project,vehicles=[],user,onUpdate}){
 const econ=getProjectEconomics2027(project,{vehicles},user);
 if(!econ)return null;
 const executive=economicsExecutive2027(econ);
 return h('div',{style:{marginBottom:14}},
  h(FinanceEditor2027,{project,user,onUpdate}),
  h('div',{className:'card',style:{marginBottom:10}},
   h('div',{style:{fontSize:15,fontWeight:700}},'Economía del proyecto'),
   h('div',{style:{fontSize:10,color:'var(--amber)',fontWeight:700,marginTop:4}},econ.labels[0]),
   h('div',{style:{fontSize:10,color:'var(--t2)',fontWeight:700,marginTop:3}},econ.labels[1])
  ),
  h('div',{className:'grid-4',style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:8,marginBottom:12}},
   Object.entries(executive).map(([name,item])=>h(Metric,{key:name,name,item}))
  ),
  ['A','B','C','D','E'].map(k=>h('div',{key:k,className:'card',style:{marginBottom:10}},
   h('div',{style:{fontSize:12,fontWeight:700,marginBottom:6}},layerNames[k]),
   k==='B'&&econ.B.ordenes?.length>0&&h('div',{style:{marginBottom:7}},
     econ.B.ordenes.map(oc=>h('div',{key:oc.id||oc.folio,style:{fontSize:10,padding:'6px 0',borderTop:'1px solid var(--b2)'}},
       h('strong',null,oc.folio||oc.id||'OC'),' · Base IVA: ',oc.baseIva,
       h('div',{style:{color:'var(--t2)',marginTop:3}},'Subtotal '+fmt(oc.subtotal)+' · IVA '+fmt(oc.iva)+' · Total '+fmt(oc.total)),
       oc.lines.map((ln,i)=>h('div',{key:i,style:{color:'var(--t2)',marginTop:2}},ln.concept+' · Cant. '+(ln.cantidad??'No disponible')+' · Precio s/IVA '+(ln.precioUnit??'No disponible')+' · Subtotal '+fmt(ln.subtotal)+' · IVA '+fmt(ln.iva)+' · Total '+fmt(ln.total)))
     ))
   ),
   Object.entries(econ[k]).map(([name,item])=>h(LayerLine,{key:name,name,item}))
  )),
  h('div',{className:'card',style:{fontSize:10,color:'var(--t2)'}},
   'Economía muestra utilidad económica y flujo por separado. Una OC reconoce costo según P03-06, pero no equivale a pago; una factura no equivale a cobro y un estado “Cobrada” sin monto/fecha no se interpreta como cobranza real.'
  )
 );
}
