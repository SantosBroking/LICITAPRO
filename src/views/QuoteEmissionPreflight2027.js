import {companyDirectoryV2,resolveQuoteIssuerV2,companyPdfFieldsV2} from '../lib/company_directory_v2.js';
import {h,useState} from '../lib/core.js';

export const EMISSION_CONDITION_TEMPLATES=[
  ['Forma de pago','Favor de especificar en la orden de compra: uso de CFDI, método y forma de pago.'],
  ['Tiempo de entrega','Tiempo de entrega aproximado; las fechas de entrega pueden variar.'],
  ['Garantía','12 meses a partir de la entrega en almacén del cliente contra defectos de fabricación.'],
  ['Garantía (logística)','En caso de garantía, no nos responsabilizamos por pago de fletes o servicio de logística para el arribo a revisión y diagnóstico en laboratorio.'],
  ['Envío','Servicio de envío no incluido.'],
  ['Instalación','Ninguna solución incluye servicio de instalación en el costo ofertado, salvo que se especifique.'],
  ['Cambios y devoluciones','No se hacen cambios ni devoluciones de equipo en línea industrial.'],
  ['Cancelación','Una vez aceptada la cotización y/o enviada la orden de compra, si desea cancelar tendrá una penalización del 10% sobre el monto de la cotización u orden de compra.'],
  ['Trabajos de terceros','No nos hacemos responsables por instalaciones o modificaciones efectuadas por personal ajeno a esta empresa.'],
  ['Vigencia','Esta cotización tiene una vigencia de 20 días naturales.'],
];

export default function QuoteEmissionPreflight2027({cot={},project={},config={},companies=[],onCancel,onConfirm}){
  const [draft,setDraft]=useState(()=>({
    emitterIdV2:cot.emitterIdV2||null,
    municipio:cot.municipio||project?.municipio||'',
    dependenciaCotizacion:cot.dependenciaCotizacion||project?.dependencia||'',
    nivelGobiernoCotizacion:cot.nivelGobiernoCotizacion||project?.nivelGobierno||'',
    vigenciaDias:cot.vigenciaDias||20,
    vendedor:cot.vendedor||'',
    vendedorCorreo:cot.vendedorCorreo||'',
    condicionesComerciales:cot.condicionesComerciales||'',
    condicionesLista:(cot.condicionesLista||[]).map(x=>({...x})),
  }));
  const addCondition=(titulo='',texto='')=>setDraft(d=>({...d,condicionesLista:[...(d.condicionesLista||[]),{
    id:'emit-cond-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),titulo,texto
  }]}));
  const updateCondition=(id,k,v)=>setDraft(d=>({...d,condicionesLista:(d.condicionesLista||[]).map(x=>x.id===id?{...x,[k]:v}:x)}));
  const removeCondition=id=>setDraft(d=>({...d,condicionesLista:(d.condicionesLista||[]).filter(x=>x.id!==id)}));
  const saved=(config?.condicionesGuardadas||[]);
  const issuer=resolveQuoteIssuerV2(project,draft,companies),issuerCheck=companyPdfFieldsV2(issuer);

  return h('div',{style:{position:'fixed',inset:0,zIndex:10000,background:'rgba(0,0,0,.48)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}},
    h('div',{className:'card',style:{width:'min(900px,100%)',maxHeight:'90vh',overflowY:'auto',padding:18,boxShadow:'0 20px 60px rgba(0,0,0,.25)'}},
      h('div',{style:{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start',marginBottom:14}},
        h('div',null,
          h('div',{style:{fontSize:16,fontWeight:700}},'Antes de generar la cotización'),
          h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:3}},'Completa destino, vigencia y condiciones que aparecerán en el PDF. Se guardan en este borrador.')
        ),
        h('button',{onClick:onCancel,style:{minHeight:40}},'×')
      ),
      h('label',{style:{display:'block',marginBottom:12}},'Empresa emisora de la cotización',h('select',{value:draft.emitterIdV2||'',onChange:e=>setDraft({...draft,emitterIdV2:e.target.value||null})},h('option',{value:''},'Gestora por defecto: '+(project.company||'sin empresa')),companyDirectoryV2(companies).map(c=>h('option',{key:c.id,value:c.id},c.name))),!issuerCheck.ok&&h('div',{role:'alert',style:{color:'var(--red)',fontSize:12}},'No se puede generar: '+issuerCheck.missing.join(', '))),
      h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:14}},
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Destino / municipio',
          h('input',{value:draft.municipio,onChange:e=>setDraft({...draft,municipio:e.target.value}),placeholder:'Ej. Municipio de...',style:{marginTop:4}})
        ),
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Nivel de gobierno',
          h('input',{value:draft.nivelGobiernoCotizacion,onChange:e=>setDraft({...draft,nivelGobiernoCotizacion:e.target.value}),placeholder:'Federal / Estatal / Municipal / Privado',style:{marginTop:4}})
        ),
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Dependencia / área',
          h('input',{value:draft.dependenciaCotizacion,onChange:e=>setDraft({...draft,dependenciaCotizacion:e.target.value}),placeholder:'Nombre de dependencia o área',style:{marginTop:4}})
        ),
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Vigencia (días naturales)',
          h('input',{type:'number',min:1,value:draft.vigenciaDias,onChange:e=>setDraft({...draft,vigenciaDias:Number(e.target.value)||20}),style:{marginTop:4}})
        ),
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Vendedor / contacto',
          h('input',{value:draft.vendedor,onChange:e=>setDraft({...draft,vendedor:e.target.value}),style:{marginTop:4}})
        ),
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Correo del contacto',
          h('input',{type:'email',value:draft.vendedorCorreo,onChange:e=>setDraft({...draft,vendedorCorreo:e.target.value}),style:{marginTop:4}})
        )
      ),
      h('label',{style:{fontSize:11,color:'var(--t2)'}},'Condición / nota general (opcional)',
        h('textarea',{value:draft.condicionesComerciales,onChange:e=>setDraft({...draft,condicionesComerciales:e.target.value}),rows:2,style:{marginTop:4,resize:'vertical'}})
      ),
      h('div',{style:{marginTop:16,marginBottom:6,fontSize:13,fontWeight:700}},'Condiciones de la cotización'),
      saved.length>0&&h('div',{style:{padding:'9px 10px',background:'var(--bg2)',borderRadius:8,marginBottom:8}},
        h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:6}},'Biblioteca'),
        h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},saved.map((g,i)=>h('button',{key:i,onClick:()=>addCondition(g.titulo||'',g.texto||''),style:{fontSize:10,padding:'4px 9px'}},'+ '+(g.titulo||String(g.texto||'').slice(0,24)))))
      ),
      h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',marginBottom:10}},
        EMISSION_CONDITION_TEMPLATES.map(([t,tx])=>h('button',{key:t,onClick:()=>addCondition(t,tx),style:{fontSize:10,padding:'4px 9px'}},'+ '+t)),
        h('button',{className:'bp',onClick:()=>addCondition(),style:{fontSize:10,padding:'4px 9px'}},'+ Condición personalizada')
      ),
      (draft.condicionesLista||[]).length===0
        ? h('div',{style:{fontSize:11,color:'var(--t3)',padding:'8px 0 12px'}},'Sin condiciones adicionales.')
        : h('div',null,(draft.condicionesLista||[]).map((item,idx)=>h('div',{key:item.id||idx,style:{display:'grid',gridTemplateColumns:'1fr 34px',gap:8,padding:'8px 0',borderTop:'.5px solid var(--b3)'}},
            h('div',null,
              h('input',{value:item.titulo||'',onChange:e=>updateCondition(item.id,'titulo',e.target.value),placeholder:'Título',style:{fontSize:11,fontWeight:600,marginBottom:5}}),
              h('textarea',{value:item.texto||'',onChange:e=>updateCondition(item.id,'texto',e.target.value),placeholder:'Texto de la condición',rows:2,style:{fontSize:11,resize:'vertical'}})
            ),
            h('button',{onClick:()=>removeCondition(item.id),style:{color:'var(--red)',minHeight:40}},'×')
          ))),
      h('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,marginTop:16,paddingTop:12,borderTop:'.5px solid var(--b3)'}},
        h('button',{onClick:onCancel,style:{minHeight:44}},'Cancelar'),
        h('button',{className:'bp',disabled:!issuerCheck.ok,onClick:()=>{if(issuerCheck.ok)onConfirm(draft);},style:{minHeight:44}},'Generar cotización')
      )
    )
  );
}
