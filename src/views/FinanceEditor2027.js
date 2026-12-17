import {h} from '../lib/core.js';
import {canWriteEconomics2027} from '../lib/financial_rules2027.js';
import {normalizeFinance2027,makeCashEvent2027,makeIndirectCost2027,makeFunding2027,makeOtherDisbursement2027,makeReturnEvent2027,makeBondEvent2027,makeIntercompanyEvent2027,validateFinance2027,acceptNonNegativeInput2027,isNegativeInputAttempt2027} from '../lib/finance_model2027.js';
import {calcCotizacion} from '../lib/calc.js';

const input=(value,onChange,props={})=>h('input',{value:value??'',onChange:e=>onChange(e.target.value),style:{fontSize:13,minHeight:42,padding:'8px 10px'},...props});
// QA-04 / UX-P03: si el usuario inicia un intento negativo, se rechaza la
// secuencia completa hasta blur; así "-500" no puede transformarse en "500".
const num=(value,onChange,props={})=>{
 const {onBlur,onKeyDown,onPaste,...rest}=props;
 const markRejected=t=>{t.dataset.lpNegativeBlocked='1';t.setCustomValidity('No se permiten importes negativos');};
 const clearRejected=t=>{delete t.dataset.lpNegativeBlocked;t.setCustomValidity('');};
 return h('input',{
  value:value??'',
  onKeyDown:e=>{if(e.key==='-'||e.key==='Subtract'){e.preventDefault();markRejected(e.currentTarget);return;}if(onKeyDown)onKeyDown(e);},
  onPaste:e=>{const text=e.clipboardData?.getData('text')||'';if(isNegativeInputAttempt2027(text)){e.preventDefault();markRejected(e.currentTarget);return;}if(onPaste)onPaste(e);},
  onChange:e=>{const t=e.target;if(t.dataset.lpNegativeBlocked==='1'){t.value=value??'';return;}if(!acceptNonNegativeInput2027(t.value,!!(t.validity&&t.validity.badInput))){markRejected(t);t.value=value??'';return;}clearRejected(t);onChange(t.value);},
  onBlur:e=>{clearRejected(e.currentTarget);if(onBlur)onBlur(e);},
  style:{fontSize:13,minHeight:42,padding:'8px 10px'},type:'number',step:'0.01',min:'0',...rest
 });
};
const date=(value,onChange)=>input(value,onChange,{type:'date'});
const money=v=>Number.isFinite(Number(v))?Number(v).toLocaleString('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:2,maximumFractionDigits:2}):'—';

export default function FinanceEditor2027({project,user,onUpdate}){
 if(!canWriteEconomics2027(user)||typeof onUpdate!=='function')return null;
 const f=normalizeFinance2027(project.finance2027||{});
 const save=next=>onUpdate({...project,finance2027:normalizeFinance2027(next)});
 const patch=(key,value)=>save({...f,[key]:value});
 const updateRow=(key,id,field,value)=>patch(key,(f[key]||[]).map(x=>x.id===id?{...x,[field]:value}:x));
 const removeRow=(key,id)=>patch(key,(f[key]||[]).filter(x=>x.id!==id));
 const validation=validateFinance2027(f);
 const actor=user?.email||user?.name||user?.id||'usuario';
 const quoteCalc=calcCotizacion(project.cotizacion||{});
 const quoteOfferSubtotal=Number(quoteCalc?.ventaSIVA)||null;
 const ceiling=f.ceilingValue||{subtotal:''};
 const offer=f.offerValue||{subtotal:''};
 const contract=f.contractValue||{subtotal:'',capturedBy:'',capturedAt:'',validatedBy:'',validatedAt:''};
 const ocRefs=(project.ordenesCompra||[]).map(oc=>({value:String(oc.id||oc.folio||''),label:oc.folio||oc.id||'OC'})).filter(x=>x.value);
 const setFinancialClose=checked=>save({...f,
  financialCloseConfirmed:checked,
  financialCloseDate:checked?(f.financialCloseDate||new Date().toISOString().slice(0,10)):'',
  financialClosedBy:checked?(f.financialClosedBy||actor):''
 });
 const setCeiling=value=>patch('ceilingValue',value===''?null:{subtotal:value,capturedBy:actor,capturedAt:new Date().toISOString()});
 const setOffer=value=>patch('offerValue',value===''?null:{subtotal:value,capturedBy:actor,capturedAt:new Date().toISOString()});
 const setContract=(field,value)=>patch('contractValue',{...contract,[field]:value,capturedBy:contract.capturedBy||actor,capturedAt:contract.capturedAt||new Date().toISOString()});

 return h('div',{className:'card',style:{marginBottom:14,borderLeft:'3px solid var(--blue)',padding:18}},
  h('div',{style:{fontSize:18,fontWeight:800}},'Captura financiera · Preview'),
  h('div',{style:{fontSize:12,color:'var(--t2)',margin:'3px 0 12px',fontWeight:500}},'Fechas y montos estimados se mantienen separados de los reales. Importes capturados aquí son subtotal sin IVA; Economía muestra Subtotal + IVA + Total.'),
  !validation.ok&&h('div',{style:{fontSize:12,color:'var(--red)',fontWeight:700,padding:'10px 12px',background:'var(--red-bg)',borderRadius:6,marginBottom:12}},'Revisa estos datos: '+validation.issues.join(' · ')),

  h('div',{style:{fontSize:14,fontWeight:800,marginBottom:4}},'Techo, oferta y adjudicación'),
  h('div',{style:{fontSize:10.5,color:'var(--t2)',marginBottom:8,fontWeight:500}},'El techo es opcional y solo sirve como referencia. La economía usa el precio de venta/oferta; el monto adjudicado/contratado se captura después del fallo o contrato.'),
  h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12,marginBottom:12}},
    h('label',{style:{fontSize:11.5,color:'var(--t2)',fontWeight:600}},'Techo / presupuesto máximo (opcional)',
      num(ceiling.subtotal,v=>setCeiling(v),{placeholder:'No requerido'})
    ),
    h('label',{style:{fontSize:11.5,color:'var(--t2)',fontWeight:600}},quoteOfferSubtotal!==null?'Precio de venta / oferta · desde cotización':'Precio de venta / oferta',
      quoteOfferSubtotal!==null
        ? h('div',null,
            input(money(quoteOfferSubtotal),()=>{},{readOnly:true,title:'Se calcula automáticamente desde la cotización vigente',style:{fontSize:14,fontWeight:800,color:'var(--t1)',background:'var(--bg2)'}}),
            h('div',{style:{fontSize:11.5,color:'var(--t2)',marginTop:4}},
              'Subtotal s/IVA: ',money(quoteOfferSubtotal),' · IVA 16%: ',money(quoteOfferSubtotal*.16),' · Total c/IVA: ',money(quoteOfferSubtotal*1.16)
            )
          )
        : num(offer.subtotal,v=>setOffer(v),{placeholder:'Subtotal sin IVA'})
    ),
    h('label',{style:{fontSize:11.5,color:'var(--t2)',fontWeight:600}},'Monto adjudicado / contratado (posterior)',
      num(contract.subtotal,v=>setContract('subtotal',v),{placeholder:'Se llena después del fallo/contrato'})
    )
  ),
  h('div',{style:{fontSize:12,color:'var(--t1)',fontWeight:500,marginBottom:14}},
    quoteOfferSubtotal!==null
      ? 'Oferta usada: cotización vigente · se actualiza automáticamente al cambiar partidas/equipo/servicios.'
      : offer.subtotal!==''&&offer.subtotal!==null
        ? 'Oferta usada: captura manual · '+actor
        : 'Falta precio de venta/oferta para proyectar la economía.'
  ),

  h('div',{style:{padding:'11px 12px',border:'1px solid var(--b2)',borderRadius:7,marginBottom:16,background:'var(--bg2)'}},
    h('label',{style:{display:'flex',gap:9,alignItems:'center',fontSize:12,fontWeight:800}},
      h('input',{type:'checkbox',checked:f.financialCloseConfirmed===true,onChange:e=>setFinancialClose(e.target.checked)}),
      'Confirmar cierre financiero del proyecto'
    ),
    h('div',{style:{fontSize:10.5,color:'var(--t2)',marginTop:5}},'Mientras no exista cierre explícito, Economía muestra resultado reconocido PARCIAL y no utilidad final ni ROIC.'),
    f.financialCloseConfirmed&&h('div',{style:{display:'grid',gridTemplateColumns:'minmax(180px,240px) 1fr',gap:10,alignItems:'end',marginTop:10}},
      h('label',{style:{fontSize:10,fontWeight:700}},'Fecha de cierre',date(f.financialCloseDate,v=>patch('financialCloseDate',v))),
      h('div',{style:{fontSize:10.5,color:'var(--t2)',paddingBottom:8}},'Confirmado por: '+(f.financialClosedBy||actor))
    )
  ),

  h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginBottom:9}},
    h('div',{style:{fontSize:14,fontWeight:800}},'Cobros y pagos'),
    h('div',{style:{display:'flex',gap:6}},
      h('button',{onClick:()=>patch('cashEvents',[...f.cashEvents,makeCashEvent2027('cobro')]),style:{fontSize:12,padding:'8px 12px'}},'+ Cobro'),
      h('button',{onClick:()=>patch('cashEvents',[...f.cashEvents,makeCashEvent2027('pago')]),style:{fontSize:12,padding:'8px 12px'}},'+ Pago')
    )
  ),
  f.cashEvents.length===0?h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:12}},'Sin eventos de caja capturados.'):
   h('div',{style:{overflowX:'auto',marginBottom:14}},
    h('table',{style:{fontSize:12,minWidth:1080}},
      h('thead',null,h('tr',null,['Tipo','Contraparte','Subtotal estimado','Fecha estimada','Subtotal real','Fecha real','Estatus','Documento','Obligación / OC',''].map(x=>h('th',{key:x},x)))),
      h('tbody',null,f.cashEvents.map(e=>h('tr',{key:e.id},
        h('td',null,h('select',{value:e.type,onChange:x=>updateRow('cashEvents',e.id,'type',x.target.value),style:{fontSize:12,padding:'8px 12px'}},h('option',{value:'cobro'},'Cobro'),h('option',{value:'pago'},'Pago'))),
        h('td',null,input(e.counterparty,v=>updateRow('cashEvents',e.id,'counterparty',v))),
        h('td',null,num(e.estimatedSubtotal,v=>updateRow('cashEvents',e.id,'estimatedSubtotal',v))),
        h('td',null,date(e.estimatedDate,v=>updateRow('cashEvents',e.id,'estimatedDate',v))),
        h('td',null,num(e.realSubtotal,v=>updateRow('cashEvents',e.id,'realSubtotal',v))),
        h('td',null,date(e.realDate,v=>updateRow('cashEvents',e.id,'realDate',v))),
        h('td',null,input(e.status,v=>updateRow('cashEvents',e.id,'status',v))),
        h('td',null,input(e.documentRef,v=>updateRow('cashEvents',e.id,'documentRef',v))),
        h('td',null,e.type==='pago'
          ? h('select',{value:e.obligationRef||'',onChange:x=>updateRow('cashEvents',e.id,'obligationRef',x.target.value),style:{fontSize:12,padding:'8px 10px',minWidth:135}},
              h('option',{value:''},'— Sin vínculo —'),
              ...ocRefs.map(o=>h('option',{key:o.value,value:o.value},o.label)))
          : h('span',{style:{color:'var(--t3)'}},'—')),
        h('td',null,h('button',{onClick:()=>removeRow('cashEvents',e.id),style:{color:'var(--red)'}},'×'))
      )))
    )
   ),

  h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginBottom:9}},
    h('div',{style:{fontSize:14,fontWeight:800}},'Gastos indirectos asignados'),
    h('button',{onClick:()=>patch('indirectCosts',[...f.indirectCosts,makeIndirectCost2027()]),style:{fontSize:12,padding:'8px 12px'}},'+ Indirecto')
  ),
  f.indirectCosts.map(x=>h('div',{key:x.id,style:{display:'grid',gridTemplateColumns:'1.3fr .7fr .8fr 1fr 34px',gap:6,marginBottom:9}},
    input(x.concept,v=>updateRow('indirectCosts',x.id,'concept',v),{placeholder:'Concepto'}),
    num(x.subtotal,v=>updateRow('indirectCosts',x.id,'subtotal',v),{placeholder:'Subtotal'}),
    date(x.assignedAt,v=>updateRow('indirectCosts',x.id,'assignedAt',v)),
    input(x.evidenceRef,v=>updateRow('indirectCosts',x.id,'evidenceRef',v),{placeholder:'Evidencia / referencia'}),
    h('button',{onClick:()=>removeRow('indirectCosts',x.id),style:{color:'var(--red)'}},'×')
  )),

  h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10,margin:'20px 0'}},
    h('label',{style:{fontSize:10,fontWeight:700}},'Inventario previo · costo histórico (subtotal s/IVA)',num(f.inventoryHistoricalCost,v=>patch('inventoryHistoricalCost',v),{style:{marginTop:5}})),
    h('label',{style:{fontSize:10,fontWeight:700}},'Fecha de asignación del inventario',date(f.inventoryAssignedDate,v=>patch('inventoryAssignedDate',v))),
    Number(f.inventoryHistoricalCost)>0&&ocRefs.length>0&&h('label',{style:{fontSize:11,fontWeight:700,display:'flex',gap:8,alignItems:'center',padding:'8px 10px',border:'1px solid var(--amber)',borderRadius:6}},
      h('input',{type:'checkbox',checked:f.inventoryCostReconciled===true,onChange:e=>patch('inventoryCostReconciled',e.target.checked)}),
      'Confirmo que este inventario no está duplicado en las OC del proyecto'
    )
  ),
  Number(f.inventoryHistoricalCost)>0&&h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:-12,marginBottom:18}},'El costo histórico entra al costo económico y al capital desde su fecha de asignación. No vuelvas a capturar la compra histórica como pago del proyecto.'),

  h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginBottom:9}},
    h('div',{style:{fontSize:14,fontWeight:800}},'Otros desembolsos reales'),
    h('button',{onClick:()=>patch('otherDisbursements',[...f.otherDisbursements,makeOtherDisbursement2027()]),style:{fontSize:12,padding:'8px 12px'}},'+ Desembolso')
  ),
  f.otherDisbursements.map(x=>h('div',{key:x.id,style:{display:'grid',gridTemplateColumns:'1.3fr .7fr .8fr 34px',gap:6,marginBottom:9}},
    input(x.concept,v=>updateRow('otherDisbursements',x.id,'concept',v),{placeholder:'Concepto'}),
    num(x.subtotal,v=>updateRow('otherDisbursements',x.id,'subtotal',v),{placeholder:'Subtotal'}),
    date(x.realDate,v=>updateRow('otherDisbursements',x.id,'realDate',v)),
    h('button',{onClick:()=>removeRow('otherDisbursements',x.id),style:{color:'var(--red)'}},'×')
  )),

  h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'20px 0 9px'}},
    h('div',null,
      h('div',{style:{fontSize:14,fontWeight:800}},'Retornos reales'),
      h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:2}},'El costo de facturero se calcula automáticamente al 4% del subtotal del retorno antes de IVA.')
    ),
    h('button',{onClick:()=>patch('returnEvents',[...f.returnEvents,makeReturnEvent2027()]),style:{fontSize:12,padding:'8px 12px'}},'+ Retorno')
  ),
  f.returnEvents.map(x=>h('div',{key:x.id,style:{display:'grid',gridTemplateColumns:'1.2fr .7fr .8fr 1fr 34px',gap:6,marginBottom:9}},
    input(x.concept,v=>updateRow('returnEvents',x.id,'concept',v),{placeholder:'Concepto'}),
    num(x.subtotal,v=>updateRow('returnEvents',x.id,'subtotal',v),{placeholder:'Subtotal s/IVA'}),
    date(x.effectiveDate,v=>updateRow('returnEvents',x.id,'effectiveDate',v)),
    input(x.evidenceRef,v=>updateRow('returnEvents',x.id,'evidenceRef',v),{placeholder:'Factura / evidencia'}),
    h('button',{onClick:()=>removeRow('returnEvents',x.id),style:{color:'var(--red)'}},'×')
  )),

  h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'20px 0 9px'}},
    h('div',null,
      h('div',{style:{fontSize:14,fontWeight:800}},'Fianzas reales'),
      h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:2}},'Se reconoce el costo completo en la fecha de contratación/emisión; no se prorratea.')
    ),
    h('button',{onClick:()=>patch('bondEvents',[...f.bondEvents,makeBondEvent2027()]),style:{fontSize:12,padding:'8px 12px'}},'+ Fianza')
  ),
  f.bondEvents.map(x=>h('div',{key:x.id,style:{display:'grid',gridTemplateColumns:'1.2fr .7fr .8fr 1fr 34px',gap:6,marginBottom:9}},
    input(x.concept,v=>updateRow('bondEvents',x.id,'concept',v),{placeholder:'Concepto'}),
    num(x.subtotal,v=>updateRow('bondEvents',x.id,'subtotal',v),{placeholder:'Subtotal s/IVA'}),
    date(x.issuedDate,v=>updateRow('bondEvents',x.id,'issuedDate',v)),
    input(x.evidenceRef,v=>updateRow('bondEvents',x.id,'evidenceRef',v),{placeholder:'Póliza / evidencia'}),
    h('button',{onClick:()=>removeRow('bondEvents',x.id),style:{color:'var(--red)'}},'×')
  )),

  h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'20px 0 9px'}},
    h('div',null,
      h('div',{style:{fontSize:14,fontWeight:800}},'Intercompañía'),
      h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:2}},'Captura explícita caso por caso. Se conserva en la empresa y se marca para eliminación en consolidado de grupo.')
    ),
    h('button',{onClick:()=>patch('intercompany',[...f.intercompany,makeIntercompanyEvent2027()]),style:{fontSize:12,padding:'8px 12px'}},'+ Intercompañía')
  ),
  f.intercompany.map(x=>h('div',{key:x.id,style:{display:'grid',gridTemplateColumns:'1fr 1.2fr .7fr .7fr .8fr .8fr 34px',gap:6,marginBottom:9,overflowX:'auto'}},
    input(x.counterpartyCompany,v=>updateRow('intercompany',x.id,'counterpartyCompany',v),{placeholder:'Empresa contraparte'}),
    input(x.concept,v=>updateRow('intercompany',x.id,'concept',v),{placeholder:'Concepto'}),
    h('select',{value:x.direction,onChange:e=>updateRow('intercompany',x.id,'direction',e.target.value),style:{fontSize:12,padding:'8px 12px'}},
      h('option',{value:'cost'},'Costo'),
      h('option',{value:'income'},'Ingreso')
    ),
    num(x.subtotal,v=>updateRow('intercompany',x.id,'subtotal',v),{placeholder:'Subtotal'}),
    date(x.realDate,v=>updateRow('intercompany',x.id,'realDate',v)),
    h('div',{style:{fontSize:11,color:'var(--t2)',display:'flex',alignItems:'center'}},'✓ Eliminar en consolidado'),
    h('button',{onClick:()=>removeRow('intercompany',x.id),style:{color:'var(--red)'}},'×')
  )),

  h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'20px 0 9px'}},
    h('div',{style:{fontSize:14,fontWeight:800}},'Fondeo'),
    h('button',{onClick:()=>patch('funding',[...f.funding,makeFunding2027()]),style:{fontSize:12,padding:'8px 12px'}},'+ Fuente')
  ),
  f.funding.map(x=>h('div',{key:x.id,style:{display:'grid',gridTemplateColumns:'1.2fr .7fr .6fr .8fr .8fr .8fr 34px',gap:6,marginBottom:9,overflowX:'auto'}},
    input(x.fundingSource,v=>updateRow('funding',x.id,'fundingSource',v),{placeholder:'Fuente'}),
    num(x.principal,v=>updateRow('funding',x.id,'principal',v),{placeholder:'Principal'}),
    num(x.rateOrCost,v=>updateRow('funding',x.id,'rateOrCost',v),{placeholder:'Tasa/costo'}),
    date(x.startDate,v=>updateRow('funding',x.id,'startDate',v)),
    date(x.endDate,v=>updateRow('funding',x.id,'endDate',v)),
    num(x.financialCostReal,v=>updateRow('funding',x.id,'financialCostReal',v),{placeholder:'Costo real'}),
    h('button',{onClick:()=>removeRow('funding',x.id),style:{color:'var(--red)'}},'×')
  )),
  h('div',{style:{fontSize:11.5,color:'var(--t2)',fontWeight:500,marginTop:10}},'La tasa/costo informada no genera cálculo automático. El costo financiero real se captura conforme a la fuente utilizada; no se aplica una tasa genérica.')
 );
}
