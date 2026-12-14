// LP-2027-DEV-004 — Main Page completa, solo lectura; toda edición vive en herramientas originales.
import { h } from '../lib/core.js';
import { buildProjectOverview2027 } from '../lib/project_overview2027.js';
import { fmt } from '../lib/utils.js';
import { getProjectSupplyState, SUPPLY_DATA_UNAVAILABLE } from '../lib/supply_contracts2027.js';

function Fact({label,item}){
 return h('div',{className:'card',style:{padding:11,minWidth:0}},
  h('div',{style:{fontSize:9.5,color:'var(--t3)',marginBottom:4}},label),
  h('div',{style:{fontSize:12,fontWeight:600,lineHeight:1.45,wordBreak:'break-word'}},String(item?.value??'Dato no disponible')),
  h('div',{style:{fontSize:9,color:'var(--t3)',marginTop:5}},'Fuente: '+(item?.source||'—')),
  item?.note&&h('div',{style:{fontSize:9,color:'var(--amber)',marginTop:3}},item.note)
 );
}
function Block({title,children,open=true}){
 return h('details',{className:'card',open,style:{marginBottom:10}},
  h('summary',{style:{fontSize:12,fontWeight:700,cursor:'pointer',minHeight:42,display:'flex',alignItems:'center'}},title),
  h('div',{style:{paddingTop:5}},children)
 );
}
function Go({children,onClick}){
 return h('button',{onClick,style:{width:'100%',textAlign:'left',padding:'8px 9px',marginBottom:5,minHeight:42}},children);
}
function sourceLine(source){return h('div',{style:{fontSize:8.8,color:'var(--t3)',marginTop:2}},'Fuente: '+source);}

export default function ProjectMain2027({project,vehicles=[],inboxItems=[],onSection,user}){
 const o=buildProjectOverview2027(project,{vehicles,inboxItems},user);
 const b=o.basic;
 const q=o.quantities;
 const econ=o.economy;
 const supplyDeps=project?.__pkg02Supply||{};
 const supply=getProjectSupplyState(project,{needs:supplyDeps.needs,purchases:supplyDeps.purchases,receipts:supplyDeps.receipts,assignments:supplyDeps.assignments,deliveries:supplyDeps.deliveries});
 const supplyRows=Object.values(supply).flat();
 const sumSupply=key=>{
   const vals=supplyRows.map(r=>r?.[key]?.value).filter(v=>v!==undefined&&v!==null&&v!==SUPPLY_DATA_UNAVAILABLE&&Number.isFinite(Number(v)));
   return vals.length?{value:vals.reduce((s,v)=>s+Number(v),0),source:'getProjectSupplyState'}:{value:'Dato no disponible',source:'getProjectSupplyState'};
 };
 const purchasedSupply=sumSupply('purchased');
 const receivedSupply=sumSupply('received');
 return h('div',{style:{marginBottom:16}},
  h('div',{className:'card',style:{marginBottom:10,position:'sticky',top:0,zIndex:12}},
   h('div',{style:{display:'flex',justifyContent:'space-between',gap:10,alignItems:'flex-start',flexWrap:'wrap'}},
    h('div',{style:{minWidth:0}},
     h('div',{style:{fontSize:17,fontWeight:700}},project.name||'Proyecto'),
     h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:4}},b.society.value+' · '+b.contractual.status.value)
    ),
    h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},
     h('button',{onClick:()=>onSection('comercial'),style:{minHeight:42}},user?.role==='admin'?'Cotización':'Cotización operativa'),
     h('button',{onClick:()=>onSection('ejecucion'),style:{minHeight:42}},'Vehículos'),
     h('button',{onClick:()=>onSection('expediente'),style:{minHeight:42}},'Documentos'),
     h('button',{onClick:()=>onSection('abastecimiento'),style:{minHeight:42}},'OC')
    )
   )
  ),

  h(Block,{title:'Qué falta y quién · '+o.whatMissing.length,open:true},
   o.whatMissing.length===0
    ? h('div',{style:{fontSize:11,color:'var(--t3)'}},'Sin bloqueos explícitos derivados de las fuentes actuales.')
    : o.whatMissing.map((x,i)=>h(Go,{key:i,onClick:()=>onSection(x.action||'general')},
        h('div',{style:{fontSize:11,fontWeight:600}},x.text),
        x.cause!==x.text&&h('div',{style:{fontSize:9.5,color:'var(--t2)',marginTop:2}},x.cause),
        h('div',{style:{fontSize:9,color:'var(--t3)',marginTop:2}},'Responsable: '+x.responsible+' · Fuente: '+x.source)
      ))
  ),

  h(Block,{title:'Cantidades y avance operativo',open:true},
   h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:7}},
    h(Fact,{label:'Ofertadas',item:q.offered}),
    h(Fact,{label:'Compradas',item:purchasedSupply}),
    h(Fact,{label:'Recibidas',item:receivedSupply.value==='Dato no disponible'?q.received:receivedSupply}),
    h(Fact,{label:'Asignadas',item:q.assigned}),
    h(Fact,{label:'Entregadas / cobradas por statusEntrega',item:q.deliveredByStatus}),
    h(Fact,{label:'Con acta de entrega',item:q.withDeliveryAct}),
    h(Fact,{label:'Avance verificable',item:o.operationalProgress})
   ),
   h('div',{style:{marginTop:8,fontSize:10,color:'var(--t2)'}},Object.entries(q.byStatus).map(([k,v])=>k+': '+v).join(' · ')||'Sin vehículos'),
   q.discrepancies.messages.map((m,i)=>h('div',{key:i,style:{fontSize:10,color:'var(--amber)',fontWeight:700,marginTop:4}},'Discrepancia: '+m))
  ),

  h(Block,{title:'Próximos compromisos · '+o.commitments.length,open:true},
   o.commitments.length?o.commitments.map((x,i)=>h(Go,{key:i,onClick:()=>onSection(x.action)},h('strong',null,x.label),x.date?' · '+x.date:'',' · '+x.detail,sourceLine(x.source)))
    :h('div',{style:{fontSize:11,color:'var(--t3)'}},'Sin compromisos próximos derivados de fechas/OC actuales.')
  ),

  h(Block,{title:'Estado del expediente',open:true},
   h('div',{style:{fontSize:11}},'Completos: '+o.documentHealth.completos+' de '+o.documentHealth.total),
   h('div',{style:{fontSize:10,color:'var(--red)',marginTop:4}},'Críticos: '+o.documentHealth.critical.length),
   h('div',{style:{fontSize:10,color:'var(--amber)',marginTop:2}},'Pendientes: '+o.documentHealth.pending.length),
   sourceLine(o.documentHealth.source),
   h('button',{onClick:()=>onSection('expediente'),style:{marginTop:7,minHeight:42}},'Abrir expediente')
  ),

  h(Block,{title:'Autorizaciones y tareas asignadas',open:user?.role==='admin'},
   o.authorizations.assignedInbox.length>0&&h('div',{style:{marginBottom:8}},
    h('div',{style:{fontSize:10,fontWeight:700,marginBottom:4}},'Inbox asignado a ti'),
    o.authorizations.assignedInbox.map(x=>h('div',{key:x.id,style:{fontSize:10,padding:'4px 0'}},(x.title||x.type)+' · '+x.status))
   ),
   user?.role==='admin'&&o.authorizations.df001&&h('div',null,
    h('div',{style:{fontSize:10}},'Participación DF-001: '+o.authorizations.df001.participation),
    o.authorizations.df001.pending.map(x=>h('div',{key:x.id,style:{fontSize:10,padding:'4px 0'}},x.type+' · esperando '+(x.assignedTo||'—')+(x.versionNumber?' · V'+x.versionNumber:''))),
    o.authorizations.df001.quotes.map(qt=>h('div',{key:qt.quoteUid,style:{fontSize:9.5,color:'var(--t2)',padding:'3px 0'}},(qt.folio||qt.quoteUid)+' · '+qt.offerState+(qt.presented?' · Presentada':'')))
   ),
   !o.authorizations.assignedInbox.length&&user?.role!=='admin'&&h('div',{style:{fontSize:11,color:'var(--t3)'}},'Sin Inbox del proyecto asignado a ti.')
  ),

  econ&&h(Block,{title:'Situación económica · fuentes existentes',open:false},
   h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:7}},
    h(Fact,{label:'Venta vigente',item:{...econ.currentQuote.ventaTotal,value:fmt(econ.currentQuote.ventaTotal.value)}}),
    h(Fact,{label:'Costo vigente',item:{...econ.currentQuote.costoTotalCIVA,value:fmt(econ.currentQuote.costoTotalCIVA.value)}}),
    h(Fact,{label:'Total OC',item:{...econ.purchaseOrdersTotal,value:fmt(econ.purchaseOrdersTotal.value)}}),
    econ.frozenOffer&&h(Fact,{label:(econ.frozenOffer.presented?'Oferta presentada':'Oferta autorizada')+' V'+econ.frozenOffer.versionNumber,item:{...econ.frozenOffer.values.ventaTotal,value:fmt(econ.frozenOffer.values.ventaTotal.value)}})
   ),
   h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:8}},'Facturación agencia: '+fmt(econ.billing.agencia.total.value)+' · gobierno: '+fmt(econ.billing.gobierno.total.value)),
   h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:4}},'Flujo: '+econ.flow.source)
  ),

  h(Block,{title:'Datos base y situación contractual',open:false},
   h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:7}},
    h(Fact,{label:'Sociedad responsable',item:b.society}),
    h(Fact,{label:'Cliente',item:b.client}),
    h(Fact,{label:'Objeto',item:b.object}),
    h(Fact,{label:'Responsable operativo',item:b.responsible}),
    h(Fact,{label:'Situación contractual',item:b.contractual.status}),
    h(Fact,{label:'Fecha contrato',item:b.contractual.contractDate}),
    h(Fact,{label:'Último cambio de estatus',item:b.contractual.lastChange})
   )
  )
 );
}
