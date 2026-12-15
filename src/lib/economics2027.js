// LP-2027-DEV-008 — capa económica de lectura DF-004.
// No modifica calc.js, Flujo.js, IVA ni PDFs.
import {calcCotizacion} from './calc.js';
import {economicsLine2027} from './economics_contracts2027.js';
import {getDocumentEvidence} from './docs_contracts2027.js';
import {purchaseOrderTotals2027,canReadEconomics2027} from './financial_rules2027.js';

const L=(value,source,meta={})=>economicsLine2027(value,source,meta);
const unavailable=(source,note)=>L(null,source,{reliability:'no disponible',note});
const numberOrNull=v=>v===null||v===undefined||v===''?null:Number(v);

function snapshotCandidate(project,deps){
 const s=deps.snapshotCalc||deps.frozenOffer?.snapshot?.calc||null;
 return s?{calc:s,asOf:deps.snapshotAsOf||deps.frozenOffer?.frozenAt||null,source:'quote_version.snapshot.calc'}:null;
}
function currentCandidate(project){
 const cot=project?.cotizacion||{};
 const hasData=(cot.partidas||[]).some(p=>p?.activo&&Number(p.cantidad)>0)||(cot.equipo||[]).some(e=>e?.usar)||(cot.servicios||[]).some(s=>s?.usar);
 return hasData?{calc:calcCotizacion(cot),asOf:project.updatedAt||project.updated_at||null,source:'calcCotizacion(project.cotizacion)'}:null;
}
function invoiceTotals(project,deps,field){
 const rows=(deps.vehicles||[]).filter(v=>(v.projectId||v.project_id)===project?.id);
 const invoices=rows.map(v=>v?.[field]).filter(f=>f?.folio);
 if(!invoices.length)return {count:0,total:null,latest:null};
 const structured=invoices.filter(f=>numberOrNull(f.total)!==null);
 const total=structured.length===invoices.length?structured.reduce((s,f)=>s+Number(f.total),0):null;
 const latest=invoices.map(f=>f.fecha).filter(Boolean).sort().at(-1)||null;
 return {count:invoices.length,total,latest};
}

export function getProjectEconomics2027(project={},deps={},user={}){
 if(!canReadEconomics2027(user))return null;
 const candidate=snapshotCandidate(project,deps)||currentCandidate(project);
 const A={};
 if(candidate){
  const c=candidate.calc||{};
  A.venta_proyectada=L(c.ventaTotal??null,candidate.source+'.ventaTotal',{reliability:'alta',granularity:'proyecto',asOf:candidate.asOf});
  A.venta_sin_iva=L(c.ventaSIVA??null,candidate.source+'.ventaSIVA',{reliability:'alta',granularity:'proyecto',asOf:candidate.asOf});
  A.costos_presupuestados=L(c.costoTotalCIVA??null,candidate.source+'.costoTotalCIVA',{reliability:'alta',granularity:'proyecto',asOf:candidate.asOf});
  A.margen_proyectado=L(c.margen??null,candidate.source+'.margen',{reliability:'alta',granularity:'proyecto',asOf:candidate.asOf});
  A.margen_neto_proyectado=L(c.margenNeto??null,candidate.source+'.margenNeto',{reliability:'alta',granularity:'proyecto',asOf:candidate.asOf});
 }else{
  A.venta_proyectada=unavailable('cotización','No existe cotización utilizable');
  A.venta_sin_iva=unavailable('cotización','No existe cotización utilizable');
  A.costos_presupuestados=unavailable('cotización','No existe cotización utilizable');
  A.margen_proyectado=unavailable('cotización','No existe cotización utilizable');
  A.margen_neto_proyectado=unavailable('cotización','No existe cotización utilizable');
 }
 A.venta_contratada=unavailable('contrato','Importe contratado no existe como dato estructurado');

 const ocs=project.ordenesCompra||[];
 const ocTotals=purchaseOrderTotals2027(ocs);
 const B={
  ordenes:ocTotals.orders.map(oc=>({id:oc.id||oc.folio||null,folio:oc.folio||null,baseIva:oc.baseIva,
    subtotal:oc.subtotal,iva:oc.iva,total:oc.total,
    lines:(oc.lines||[]).map(p=>({concept:p.descripcion||p.concepto||p.vehiculo||p.id||'Partida',cantidad:p.cantidad,precioUnit:p.precioUnit,subtotal:p.subtotal,iva:p.iva,total:p.total,source:'ordenesCompra[].partidas'}))})),
  total_comprometido:ocs.length?L(ocTotals.total,'ordenesCompra[].partidas',{reliability:'alta',granularity:'proyecto',note:'precioUnit sin IVA; desglose subtotal + IVA + total',breakdown:{subtotal:ocTotals.subtotal,iva:ocTotals.iva,total:ocTotals.total}}):unavailable('ordenesCompra','No hay órdenes de compra')
 };

 const provider=invoiceTotals(project,deps,'facturaAgencia'),customer=invoiceTotals(project,deps,'facturaGobierno');
 const C={
  evidencia_costos:getDocumentEvidence(project,'factura_proveedor',deps.documents||{},user),
  evidencia_ingresos:getDocumentEvidence(project,'factura_cliente',deps.documents||{},user),
  costos_reales:ocs.length?L(ocTotals.total,'ordenesCompra[].partidas',{reliability:'alta',granularity:'proyecto',note:'P03-06: costo reconocido desde OC; importe mostrado con IVA, base económica sin IVA en breakdown',breakdown:{subtotal:ocTotals.subtotal,iva:ocTotals.iva,total:ocTotals.total}}):unavailable('ordenesCompra','No hay OC para reconocer costo real'),
  margen_actualizado:unavailable('cobros reales + OC','P03-06: margen actualizado requiere ingreso reconocido por cobro real'),
  facturacion_cliente:customer.total===null?unavailable('vehicle.facturaGobierno','Factura existe sin monto estructurado completo'):L(customer.total,'vehicle.facturaGobierno.total',{reliability:'media',granularity:'vehículo',asOf:customer.latest}),
  facturacion_proveedor:provider.total===null?unavailable('vehicle.facturaAgencia','Factura existe sin monto estructurado completo'):L(provider.total,'vehicle.facturaAgencia.total',{reliability:'media',granularity:'vehículo',asOf:provider.latest}),
 };
 const cobrado=project.status==='cobrado'||(deps.vehicles||[]).some(v=>(v.projectId||v.project_id)===project.id&&v.statusEntrega==='Cobrada');
 const D={
  cobranza_real:cobrado?unavailable("status='cobrado' / statusEntrega='Cobrada'",'Existe estatus, pero no monto ni fecha de cobro'):unavailable('cobranza','No existe registro de cobro real'),
  pagos_reales:unavailable('pagos','No existe registro de pago real'),
  cuentas_por_cobrar:unavailable('tesorería','No existe fuente aprobada'),
  cuentas_por_pagar:unavailable('tesorería','No existe fuente aprobada'),
  flujo:deps.flowProjection?L(deps.flowProjection,'Flujo.js',{reliability:'baja',granularity:'proyecto',note:'Proyección — no es tesorería real — F08 corregido en Preview bajo P03-06'}):unavailable('Flujo.js','Proyección disponible solo como proyección; no tesorería real'),
 };
 const E={
  capital:unavailable('capital','No existe fuente'),
  financiamiento:unavailable('financiamiento','No existe fuente'),
  rentabilidad_capital:unavailable('capital','Fórmula pendiente de P03-06'),
 };
 return {A,B,C,D,E,labels:['Modelo económico validado Santiago + Mau (P03-06)','Utilidad económica ≠ flujo de efectivo']};
}

export function economicsExecutive2027(econ){
 if(!econ)return null;
 return {
  ventaProyectada:econ.A.venta_proyectada,ventaContratada:econ.A.venta_contratada,
  costosPresupuestados:econ.A.costos_presupuestados,costosComprometidos:econ.B.total_comprometido,
  costosReales:econ.C.costos_reales,margenProyectado:econ.A.margen_proyectado,
  margenActualizado:econ.C.margen_actualizado,facturacion:econ.C.facturacion_cliente,
  cobranza:econ.D.cobranza_real,cuentasPorCobrar:econ.D.cuentas_por_cobrar,
  cuentasPorPagar:econ.D.cuentas_por_pagar,capital:econ.E.capital,flujo:econ.D.flujo
 };
}
