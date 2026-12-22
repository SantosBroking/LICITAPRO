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
  A.retornos_proyectados=L(c.totalRetornos??null,candidate.source+'.totalRetornos',{reliability:'alta',granularity:'proyecto',asOf:candidate.asOf,note:'Proyección de cotización; no es retorno real'});
  A.fianzas_proyectadas=L(c.totalFianzas??null,candidate.source+'.totalFianzas',{reliability:'alta',granularity:'proyecto',asOf:candidate.asOf,note:'Proyección de cotización; no es fianza real emitida'});
 }else{
  A.venta_proyectada=unavailable('cotización','No existe cotización utilizable');
  A.venta_sin_iva=unavailable('cotización','No existe cotización utilizable');
  A.costos_presupuestados=unavailable('cotización','No existe cotización utilizable');
  A.margen_proyectado=unavailable('cotización','No existe cotización utilizable');
  A.margen_neto_proyectado=unavailable('cotización','No existe cotización utilizable');
  A.retornos_proyectados=unavailable('cotización','No existe cotización utilizable');
  A.fianzas_proyectadas=unavailable('cotización','No existe cotización utilizable');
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
 const ocPending=ocTotals.pending.length>0;
 const ocPendingReason='IVA y/o estado de OC por confirmar (V-01–V-03)';
 const B={
  ordenes:ocTotals.orders.map(oc=>({id:oc.id||oc.folio||null,folio:oc.folio||null,baseIva:oc.baseIva,state:oc.ocStateV2||null,committed:oc.committed,
    subtotal:oc.subtotal,iva:oc.iva,total:oc.total,
    lines:(oc.lines||[]).map(p=>({concept:p.descripcion||p.concepto||p.vehiculo||p.id||'Partida',cantidad:p.cantidad,precioUnit:p.precioUnit,ivaBasis:p.ivaBasis,subtotal:p.subtotal,iva:p.iva,total:p.total,source:'ordenesCompra[].partidas'}))})),
  total_comprometido:ocPending?unavailable('ordenesCompra',ocPendingReason):ocTotals.recognized.length?L(ocTotals.total,'ordenesCompra[].partidas',{reliability:'alta',granularity:'proyecto',note:'Solo OC Confirmadas y En expediente; subtotal + IVA = total',breakdown:{subtotal:ocTotals.subtotal,iva:ocTotals.iva,total:ocTotals.total}}):unavailable('ordenesCompra',ocs.length?'Sin OC confirmadas vigentes':'No hay órdenes de compra')
 };

 const provider=invoiceTotals(project,deps,'facturaAgencia'),customer=invoiceTotals(project,deps,'facturaGobierno');
 const indirect=ft.indirectCosts;
 const inventorySubtotal=ft.inventoryHistoricalCost?.subtotal||0;
 const inventoryIva=ft.inventoryHistoricalCost?.iva||0;
 const inventoryConflict=inventorySubtotal>0&&(ocTotals.recognized.length>0||ocPending)&&finance.inventoryCostReconciled!==true;
 const extraRealSubtotal=(ft.returns?.subtotal||0)+(ft.returnCashoutCost?.subtotal||0)+(ft.bonds?.subtotal||0)+(ft.intercompanyCost?.subtotal||0)+ft.financialCostReal;
 const extraRealIva=(ft.returns?.iva||0)+(ft.returnCashoutCost?.iva||0)+(ft.bonds?.iva||0)+(ft.intercompanyCost?.iva||0);
 const realCostSubtotal=ocTotals.subtotal+inventorySubtotal+(indirect?.subtotal||0)+extraRealSubtotal;
 const realCostBreakdown={subtotal:realCostSubtotal,iva:ocTotals.iva+inventoryIva+(indirect?.iva||0)+extraRealIva,total:ocTotals.total+(ft.inventoryHistoricalCost?.total||0)+(indirect?.total||0)+extraRealSubtotal+extraRealIva};
 const realIncomeSubtotal=ft.realIncomeSubtotal;
 const resultAvailable=!ocPending&&!inventoryConflict&&(realIncomeSubtotal>0||realCostSubtotal>0);
 const realProfitSubtotal=realIncomeSubtotal-realCostSubtotal;
 const realMargin=(resultAvailable&&realIncomeSubtotal>0)?realProfitSubtotal/realIncomeSubtotal:null;
 const financialClosed=finance.financialCloseConfirmed===true&&!!finance.financialCloseDate;
 const C={
  evidencia_costos:getDocumentEvidence(project,'factura_proveedor',deps.documents||{},user),
  evidencia_ingresos:getDocumentEvidence(project,'factura_cliente',deps.documents||{},user),
  ingreso_real:ft.realCollections&&ft.realCollections.subtotal>0
    ? L(ft.realCollections.total,'project.finance2027.cashEvents[cobro].real',{reliability:'alta',granularity:'proyecto',note:'Ingreso reconocido al cobro real',breakdown:ft.realCollections})
    : unavailable('project.finance2027.cashEvents','No hay cobro real con monto y fecha'),
  costos_reales:ocPending?unavailable('ordenesCompra',ocPendingReason):inventoryConflict
    ? unavailable('OC + inventario','Requiere confirmar que el inventario histórico no está duplicado en las OC')
    : realCostSubtotal>0
      ? L(realCostBreakdown.total,'ordenesCompra + inventario histórico + project.finance2027',{reliability:'alta',granularity:'proyecto',note:'OC + inventario histórico + costos reales adicionales; no equivale a pagos realizados',breakdown:realCostBreakdown})
      : unavailable('fuentes de costo','No hay costo económico reconocido'),
  inventario_asignado:inventorySubtotal>0
    ? L(ft.inventoryHistoricalCost.total,'project.finance2027.inventoryHistoricalCost',{reliability:inventoryConflict?'requiere validación':'alta',granularity:'proyecto',note:inventoryConflict?'Inventario y OC coexisten: confirmar no duplicidad antes de calcular resultado':'Costo histórico reconocido económicamente y como capital desde la fecha de asignación',breakdown:ft.inventoryHistoricalCost})
    : unavailable('project.finance2027.inventoryHistoricalCost','Sin inventario previo asignado'),
  gastos_indirectos:indirect&&indirect.subtotal>0
    ? L(indirect.total,'project.finance2027.indirectCosts',{reliability:'alta',granularity:'proyecto',note:'Asignación manual por proyecto',breakdown:indirect})
    : unavailable('project.finance2027.indirectCosts','Sin gastos indirectos asignados'),
  retornos_reales:ft.returns&&ft.returns.subtotal>0
    ? L(ft.returns.total,'project.finance2027.returnEvents',{reliability:'alta',granularity:'proyecto',note:'Retornos efectivos; separados de la proyección',breakdown:ft.returns})
    : unavailable('project.finance2027.returnEvents','Sin retornos reales capturados'),
  costo_facturero:ft.returnCashoutCost&&ft.returnCashoutCost.subtotal>0
    ? L(ft.returnCashoutCost.total,'project.finance2027.returnEvents × 4%',{reliability:'alta',granularity:'proyecto',note:'4% del subtotal antes de IVA del retorno efectivo',breakdown:ft.returnCashoutCost})
    : unavailable('project.finance2027.returnEvents','Sin costo de facturero'),
  fianzas_reales:ft.bonds&&ft.bonds.subtotal>0
    ? L(ft.bonds.total,'project.finance2027.bondEvents',{reliability:'alta',granularity:'proyecto',note:'Costo completo reconocido al contratar/emitir',breakdown:ft.bonds})
    : unavailable('project.finance2027.bondEvents','Sin fianzas reales emitidas'),
  intercompany_costo:ft.intercompanyCost&&ft.intercompanyCost.subtotal>0
    ? L(ft.intercompanyCost.total,'project.finance2027.intercompany[cost]',{reliability:'alta',granularity:'proyecto',note:'Registro individual; se elimina en consolidado de grupo',breakdown:ft.intercompanyCost})
    : unavailable('project.finance2027.intercompany','Sin costo intercompañía'),
  intercompany_ingreso:ft.intercompanyIncome&&ft.intercompanyIncome.subtotal>0
    ? L(ft.intercompanyIncome.total,'project.finance2027.intercompany[income]',{reliability:'alta',granularity:'proyecto',note:'Registro individual; se elimina en consolidado de grupo',breakdown:ft.intercompanyIncome})
    : unavailable('project.finance2027.intercompany','Sin ingreso intercompañía'),
  utilidad_real:resultAvailable
    ? L(realProfitSubtotal,'cobros reales + costos reconocidos',{reliability:financialClosed?'alta':'media',granularity:'proyecto',note:financialClosed?'Resultado reconocido al cierre financiero explícito':'PARCIAL — resultado reconocido a la fecha; no equivale a utilidad final'})
    : unavailable('fuentes reales',inventoryConflict?'Requiere reconciliar inventario histórico contra OC':ocPending?ocPendingReason:'Sin ingreso/costo real suficiente'),
  utilidad_final:financialClosed&&resultAvailable
    ? L(realProfitSubtotal,'cierre financiero + cobros reales + costos reconocidos',{reliability:'alta',granularity:'proyecto',asOf:finance.financialCloseDate,note:'Utilidad final habilitada por cierre financiero explícito'})
    : unavailable('cierre financiero','Requiere cierre financiero explícito y costos reconciliados'),
  margen_actualizado:realMargin===null
    ? unavailable('resultado reconocido / ingreso reconocido',inventoryConflict?'Requiere reconciliar inventario histórico contra OC':ocPending?ocPendingReason:'Requiere ingreso reconocido')
    : L(realMargin,'resultado reconocido / ingreso reconocido',{reliability:financialClosed?'alta':'media',granularity:'proyecto',note:financialClosed?'Margen reconocido al cierre':'PARCIAL — margen reconocido a la fecha'}),
  margen_final:financialClosed&&realMargin!==null
    ? L(realMargin,'utilidad final / ingreso reconocido',{reliability:'alta',granularity:'proyecto',asOf:finance.financialCloseDate,note:'Margen final al cierre financiero'})
    : unavailable('cierre financiero','Requiere cierre financiero explícito'),
  facturacion_cliente:customer.total===null?unavailable('vehicle.facturaGobierno','Factura existe sin monto estructurado completo'):L(customer.total,'vehicle.facturaGobierno.total',{reliability:'media',granularity:'vehículo',asOf:customer.latest}),
  facturacion_proveedor:provider.total===null?unavailable('vehicle.facturaAgencia','Factura existe sin monto estructurado completo'):L(provider.total,'vehicle.facturaAgencia.total',{reliability:'media',granularity:'vehículo',asOf:provider.latest}),
 };
 const cobrado=project.status==='cobrado'||(deps.vehicles||[]).some(v=>(v.projectId||v.project_id)===project.id&&v.statusEntrega==='Cobrada');
 const hasRealCollection=ft.realCollections&&ft.realCollections.subtotal>0;
 const hasRealPayment=ft.realPayments&&ft.realPayments.subtotal>0;
 const captured=v=>v!==null&&v!==undefined&&v!=='';
 const hasPaymentData=finance.cashEvents.some(e=>e.type==='pago'&&(captured(e.estimatedSubtotal)||captured(e.realSubtotal)));
 const obligationKeys=new Set(ocTotals.recognized.flatMap(oc=>[oc?.id,oc?.folio].filter(Boolean).map(String)));
 const realPaymentRows=finance.cashEvents.filter(e=>e.type==='pago'&&e.realDate&&captured(e.realSubtotal)&&Number(e.realSubtotal)>0);
 const unlinkedRealPayments=realPaymentRows.filter(e=>!e.obligationRef||!obligationKeys.has(String(e.obligationRef)));
 const linkedRealPaymentsSubtotal=realPaymentRows.filter(e=>e.obligationRef&&obligationKeys.has(String(e.obligationRef))).reduce((sum,e)=>sum+Math.max(0,Number(e.realSubtotal)||0),0);
 const payableSubtotal=!ocPending&&ocTotals.recognized.length&&unlinkedRealPayments.length===0?Math.max(0,ocTotals.subtotal-linkedRealPaymentsSubtotal):null;
 const payableIva=payableSubtotal===null?null:Math.round(Math.max(0,ocTotals.iva-linkedRealPaymentsSubtotal*.16)*100)/100;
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
  saldo_pagos_programados:hasPaymentData
   ? L(ft.scheduledPaymentBalanceSubtotal,'project.finance2027.cashEvents[pago]',{reliability:'media',granularity:'proyecto',note:'Calendario de caja: pagos estimados menos pagos reales; no es CxP'})
   : unavailable('project.finance2027.cashEvents[pago]','No hay pagos programados capturados'),
  cuentas_por_pagar:ocPending?unavailable('ordenesCompra',ocPendingReason):!ocTotals.recognized.length
   ? unavailable('ordenesCompra','No hay obligación reconocida por OC')
   : unlinkedRealPayments.length>0
     ? unavailable('ordenesCompra + pagos vinculados','Hay pagos reales sin vínculo a una OC; CxP no se infiere')
     : L(payableSubtotal,'ordenesCompra − pagos reales vinculados',{reliability:'alta',granularity:'proyecto',note:'Base sin IVA: OC vigentes menos pagos reales vinculados; IVA de pagos según la tasa de captura actual (16 %)',breakdown:{subtotal:payableSubtotal,iva:payableIva,total:Math.round((payableSubtotal+payableIva)*100)/100}}),
  flujo:deps.flowProjection?L(deps.flowProjection,'Flujo.js',{reliability:'baja',granularity:'proyecto',note:'Proyección — no es tesorería real — F08 corregido en Preview bajo P03-06'}):unavailable('Flujo.js','Proyección disponible solo como proyección; no tesorería real'),
 };
 const fundingPrincipal=finance.funding.reduce((s,x)=>s+(Number(x.principal)||0),0);
 const finalProfit=financialClosed&&resultAvailable?realProfitSubtotal:null;
 const roic=(finalProfit!==null&&ft.capitalMaxExposureSubtotal>0)?finalProfit/ft.capitalMaxExposureSubtotal:null;
 // QA-04A / QA-D4b: el periodo mínimo para anualizar NO está aprobado por Santiago + Mau.
 // Mientras siga pendiente, el ROIC anualizado no se muestra calculado. Se conserva la
 // base (capital promedio positivo y días observados) sin introducir ningún umbral.
 const ANNUALIZATION_PENDING_REASON_2027='Periodo mínimo para anualización pendiente de validación Santiago + Mau';
 const annualizedRoic=null;
 const roicReason=!financialClosed?'Requiere cierre financiero explícito':inventoryConflict?'Requiere reconciliar inventario histórico contra OC':'Requiere capital máximo expuesto positivo';
 const annualizedReason=ANNUALIZATION_PENDING_REASON_2027;
 const E={
  capital:(finance.cashEvents.length||finance.inventoryHistoricalCost||finance.otherDisbursements.length)
   ? L(ft.capitalExposedCurrentSubtotal,'project.finance2027',{reliability:'media',granularity:'proyecto',note:'Capital expuesto actual: max(0, pagos reales − cobros reales + inventario histórico + otros desembolsos)'})
   : unavailable('project.finance2027','Sin componentes de capital capturados'),
  posicion_neta_capital:(finance.cashEvents.length||finance.inventoryHistoricalCost||finance.otherDisbursements.length)
   ? L(ft.capitalInvestedSubtotal,'project.finance2027',{reliability:'media',granularity:'proyecto',note:'Posición neta de caja/capital; puede ser negativa al recuperar el capital y no se usa como denominador de ROIC'})
   : unavailable('project.finance2027','Sin componentes de capital capturados'),
  capital_maximo_expuesto:ft.capitalMaxExposureSubtotal===null
   ? unavailable('serie temporal de capital',ft.capitalAverageReason||'No disponible')
   : L(ft.capitalMaxExposureSubtotal,'serie temporal de capital',{reliability:'alta',granularity:'proyecto',note:'Máximo capital positivo expuesto durante el periodo observado'}),
  financiamiento:fundingPrincipal>0
   ? L(fundingPrincipal,'project.finance2027.funding',{reliability:'alta',granularity:'proyecto',note:'Principal de fuentes de fondeo capturadas; costo real separado'})
   : unavailable('project.finance2027.funding','Sin fuente de fondeo capturada'),
  costo_financiero_real:ft.financialCostReal>0
   ? L(ft.financialCostReal,'project.finance2027.funding[].financialCostReal',{reliability:'alta',granularity:'proyecto',note:'Costo real capturado por fuente; no tasa genérica'})
   : unavailable('project.finance2027.funding','Sin costo financiero real capturado'),
  rentabilidad_capital:roic===null
   ? unavailable('utilidad final / capital máximo expuesto',roicReason)
   : L(roic,'utilidad final / capital máximo expuesto',{reliability:'alta',granularity:'proyecto',note:'ROIC simple al cierre; el denominador no es el saldo final de capital'}),
  capital_promedio:ft.capitalAverageSubtotal===null
   ? unavailable('serie temporal de capital positivo',ft.capitalAverageReason||'No disponible')
   : L(ft.capitalAverageSubtotal,'serie temporal de capital positivo',{reliability:'media',granularity:'proyecto',note:'Capital positivo promedio ponderado por días entre '+ft.capitalAverageStart+' y '+ft.capitalAverageEnd}),
  rentabilidad_capital_anualizada:{...unavailable('utilidad final anualizada / capital promedio positivo',annualizedReason),
   // Base conservada para cuando exista la decisión QA-D4b (sin umbral numérico).
   basis:{capitalAverageSubtotal:ft.capitalAverageSubtotal??null,capitalAverageDays:ft.capitalAverageDays??null,finalProfitAvailable:finalProfit!==null}},
 };
 return {A,B,C,D,E,labels:['Modelo económico validado Santiago + Mau (P03-06 + QA-D1/D2/D4/D6)','Utilidad económica ≠ flujo de efectivo','Utilidad final y ROIC requieren cierre financiero explícito']};
}

export function economicsExecutive2027(econ){
 if(!econ)return null;
 return {
  techo:econ.A.techo_referencia,ventaProyectada:econ.A.venta_proyectada,ventaContratada:econ.A.venta_contratada,
  costosPresupuestados:econ.A.costos_presupuestados,costosComprometidos:econ.B.total_comprometido,
  costosReales:econ.C.costos_reales,margenProyectado:econ.A.margen_proyectado,
  resultadoReconocido:econ.C.utilidad_real,utilidadFinal:econ.C.utilidad_final,
  margenReconocido:econ.C.margen_actualizado,margenFinal:econ.C.margen_final,facturacion:econ.C.facturacion_cliente,
  cobranza:econ.D.cobranza_real,cuentasPorCobrar:econ.D.cuentas_por_cobrar,
  saldoPagosProgramados:econ.D.saldo_pagos_programados,cuentasPorPagar:econ.D.cuentas_por_pagar,
  capital:econ.E.capital,capitalMaximo:econ.E.capital_maximo_expuesto,
  rentabilidadCapital:econ.E.rentabilidad_capital,rentabilidadCapitalAnualizada:econ.E.rentabilidad_capital_anualizada,flujo:econ.D.flujo
 };
}
