// LP-2027-DEV-008 — capa económica de lectura DF-004.
// No modifica calc.js, Flujo.js, IVA ni PDFs.
import {calcCotizacion} from './calc.js';
import {economicsLine2027} from './economics_contracts2027.js';
import {getDocumentEvidence} from './docs_contracts2027.js';
import {purchaseOrderTotals2027,canReadEconomics2027} from './financial_rules2027.js';
import {financeTotals2027,normalizeFinance2027} from './finance_model2027.js';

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
 const finance=normalizeFinance2027(project.finance2027||{});
 const ft=financeTotals2027(finance);
 if(!candidate&&ft.offer){
  A.venta_proyectada=L(ft.offer.total,'project.finance2027.offerValue',{reliability:'alta',granularity:'proyecto',note:'Precio de venta/oferta manual usado solo cuando no existe cotización calculable; techo no interviene en cálculo',breakdown:ft.offer});
  A.venta_sin_iva=L(ft.offer.subtotal,'project.finance2027.offerValue.subtotal',{reliability:'alta',granularity:'proyecto',note:'Base económica manual de respaldo'});
 }
 A.techo_referencia=ft.ceiling
  ? L(ft.ceiling.total,'project.finance2027.ceilingValue',{reliability:'media',granularity:'proyecto',note:'Referencia opcional; no entra a fórmulas',breakdown:ft.ceiling})
  : unavailable('project.finance2027.ceilingValue','Techo no capturado; no es requerido');
 A.venta_contratada=ft.contract
  ? L(ft.contract.total,'project.finance2027.contractValue',{reliability:'alta',granularity:'proyecto',note:'Captura manual validada; base económica sin IVA en breakdown',breakdown:ft.contract})
  : unavailable('project.finance2027.contractValue','Importe contratado no capturado');

 const ocs=project.ordenesCompra||[];
 const ocTotals=purchaseOrderTotals2027(ocs);
 const B={
  ordenes:ocTotals.orders.map(oc=>({id:oc.id||oc.folio||null,folio:oc.folio||null,baseIva:oc.baseIva,
    subtotal:oc.subtotal,iva:oc.iva,total:oc.total,
    lines:(oc.lines||[]).map(p=>({concept:p.descripcion||p.concepto||p.vehiculo||p.id||'Partida',cantidad:p.cantidad,precioUnit:p.precioUnit,subtotal:p.subtotal,iva:p.iva,total:p.total,source:'ordenesCompra[].partidas'}))})),
  total_comprometido:ocs.length?L(ocTotals.total,'ordenesCompra[].partidas',{reliability:'alta',granularity:'proyecto',note:'precioUnit sin IVA; desglose subtotal + IVA + total',breakdown:{subtotal:ocTotals.subtotal,iva:ocTotals.iva,total:ocTotals.total}}):unavailable('ordenesCompra','No hay órdenes de compra')
 };

 const provider=invoiceTotals(project,deps,'facturaAgencia'),customer=invoiceTotals(project,deps,'facturaGobierno');
 const indirect=ft.indirectCosts;
 const realCostSubtotal=ocTotals.subtotal+(indirect?.subtotal||0);
 const realCostBreakdown={subtotal:realCostSubtotal,iva:ocTotals.iva+(indirect?.iva||0),total:ocTotals.total+(indirect?.total||0)};
 const C={
  evidencia_costos:getDocumentEvidence(project,'factura_proveedor',deps.documents||{},user),
  evidencia_ingresos:getDocumentEvidence(project,'factura_cliente',deps.documents||{},user),
  ingreso_real:ft.realCollections&&ft.realCollections.subtotal>0
    ? L(ft.realCollections.total,'project.finance2027.cashEvents[cobro].real',{reliability:'alta',granularity:'proyecto',note:'Ingreso reconocido al cobro real',breakdown:ft.realCollections})
    : unavailable('project.finance2027.cashEvents','No hay cobro real con monto y fecha'),
  costos_reales:(ocs.length||indirect?.subtotal>0)
    ? L(realCostBreakdown.total,'ordenesCompra + project.finance2027.indirectCosts',{reliability:'alta',granularity:'proyecto',note:'OC + indirectos manuales; no equivale a pagos realizados',breakdown:realCostBreakdown})
    : unavailable('ordenesCompra + indirectos','No hay costo real reconocido'),
  gastos_indirectos:indirect&&indirect.subtotal>0
    ? L(indirect.total,'project.finance2027.indirectCosts',{reliability:'alta',granularity:'proyecto',note:'Asignación manual por proyecto',breakdown:indirect})
    : unavailable('project.finance2027.indirectCosts','Sin gastos indirectos asignados'),
  margen_actualizado:unavailable('cobros reales + costos reales completos','Se mantiene No disponible hasta estructurar todas las clases de costo real necesarias'),
  facturacion_cliente:customer.total===null?unavailable('vehicle.facturaGobierno','Factura existe sin monto estructurado completo'):L(customer.total,'vehicle.facturaGobierno.total',{reliability:'media',granularity:'vehículo',asOf:customer.latest}),
  facturacion_proveedor:provider.total===null?unavailable('vehicle.facturaAgencia','Factura existe sin monto estructurado completo'):L(provider.total,'vehicle.facturaAgencia.total',{reliability:'media',granularity:'vehículo',asOf:provider.latest}),
 };
 const cobrado=project.status==='cobrado'||(deps.vehicles||[]).some(v=>(v.projectId||v.project_id)===project.id&&v.statusEntrega==='Cobrada');
 const hasRealCollection=ft.realCollections&&ft.realCollections.subtotal>0;
 const hasRealPayment=ft.realPayments&&ft.realPayments.subtotal>0;
 const D={
  cobranza_real:hasRealCollection
   ? L(ft.realCollections.total,'project.finance2027.cashEvents[cobro].real',{reliability:'alta',granularity:'proyecto',breakdown:ft.realCollections})
   : cobrado?unavailable("status='cobrado' / statusEntrega='Cobrada'",'Existe estatus, pero no monto ni fecha de cobro'):unavailable('project.finance2027.cashEvents','No existe registro de cobro real'),
  pagos_reales:hasRealPayment
   ? L(ft.realPayments.total,'project.finance2027.cashEvents[pago].real',{reliability:'alta',granularity:'proyecto',breakdown:ft.realPayments})
   : unavailable('project.finance2027.cashEvents','No existe registro de pago real'),
  cuentas_por_cobrar:ft.accountsReceivableSubtotal===null
   ? unavailable('venta contratada + cobros','Requiere venta contratada')
   : L(ft.accountsReceivableSubtotal,'project.finance2027',{reliability:'media',granularity:'proyecto',note:'Base sin IVA: venta contratada menos cobros reales'}),
  cuentas_por_pagar:L(ft.accountsPayableSubtotal,'project.finance2027.cashEvents[pago]',{reliability:'media',granularity:'proyecto',note:'Base sin IVA: pagos estimados menos pagos reales'}),
  flujo:deps.flowProjection?L(deps.flowProjection,'Flujo.js',{reliability:'baja',granularity:'proyecto',note:'Proyección — no es tesorería real — F08 corregido en Preview bajo P03-06'}):unavailable('Flujo.js','Proyección disponible solo como proyección; no tesorería real'),
 };
 const fundingPrincipal=finance.funding.reduce((s,x)=>s+(Number(x.principal)||0),0);
 const E={
  capital:(finance.cashEvents.length||finance.inventoryHistoricalCost||finance.otherDisbursements.length)
   ? L(ft.capitalInvestedSubtotal,'project.finance2027',{reliability:'media',granularity:'proyecto',note:'Pagos reales − cobros reales + inventario histórico + otros desembolsos'})
   : unavailable('project.finance2027','Sin componentes de capital capturados'),
  financiamiento:fundingPrincipal>0
   ? L(fundingPrincipal,'project.finance2027.funding',{reliability:'alta',granularity:'proyecto',note:'Principal de fuentes de fondeo capturadas; costo real separado'})
   : unavailable('project.finance2027.funding','Sin fuente de fondeo capturada'),
  costo_financiero_real:ft.financialCostReal>0
   ? L(ft.financialCostReal,'project.finance2027.funding[].financialCostReal',{reliability:'alta',granularity:'proyecto',note:'Costo real capturado por fuente; no tasa genérica'})
   : unavailable('project.finance2027.funding','Sin costo financiero real capturado'),
  rentabilidad_capital:unavailable('capital + utilidad real completa','No se calcula hasta contar con utilidad real completa y periodo suficiente'),
  rentabilidad_capital_anualizada:unavailable('capital promedio + utilidad real completa','No se calcula hasta contar con serie temporal suficiente'),
 };
 return {A,B,C,D,E,labels:['Modelo económico validado Santiago + Mau (P03-06)','Utilidad económica ≠ flujo de efectivo']};
}

export function economicsExecutive2027(econ){
 if(!econ)return null;
 return {
  techo:econ.A.techo_referencia,ventaProyectada:econ.A.venta_proyectada,ventaContratada:econ.A.venta_contratada,
  costosPresupuestados:econ.A.costos_presupuestados,costosComprometidos:econ.B.total_comprometido,
  costosReales:econ.C.costos_reales,margenProyectado:econ.A.margen_proyectado,
  margenActualizado:econ.C.margen_actualizado,facturacion:econ.C.facturacion_cliente,
  cobranza:econ.D.cobranza_real,cuentasPorCobrar:econ.D.cuentas_por_cobrar,
  cuentasPorPagar:econ.D.cuentas_por_pagar,capital:econ.E.capital,flujo:econ.D.flujo
 };
}
