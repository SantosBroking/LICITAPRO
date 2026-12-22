// LP-2027-DEV-003C — panel de decisión DF-001 dentro de Mi trabajo.
import { h, useState } from '../lib/core.js';
import { authorizationAction2027 } from '../lib/supabase.js';
import { quoteVersions2027 } from '../lib/quote_versions2027.js';
import { verifyFrozenVersion2027 } from '../lib/quote_version_model2027.js';
import {
  authorizationLine2027, authorizationBlockingReason2027,
  isCurrentAuthorizationItem2027
} from '../lib/authorization_workflow2027.js';
import { canAuthorizationActorDecide2027 } from '../lib/authorizers2027.js';
import { openPrint } from '../lib/pdf_export.js';
import { fmt, pctS } from '../lib/utils.js';

const STATUS_LABELS={
  pendiente:'Pendiente',aprobado:'Aprobado',rechazado:'Rechazado',
  cambios_solicitados:'Devuelta para corrección',en_revision:'En revisión',
  autorizada:'Autorizada',devuelta:'Devuelta',rechazada:'Rechazada',no_solicitada:'No solicitada'
};
const lastDecision=item=>{
  if(item?.decision) return item.decision;
  const hist=Array.isArray(item?.history)?item.history:[];
  return [...hist].reverse().find(x=>['aprobado','rechazado','cambios_solicitados'].includes(x?.accion))||null;
};
const fmtWhen=v=>{
  if(!v)return '—';
  try{return new Date(v).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'});}
  catch(e){return String(v);}
};
function Step({label,item,fallback}){
  const d=lastDecision(item),status=item?.status||fallback||'pendiente';
  return h('div',{style:{padding:'8px 9px',border:'1px solid var(--b2)',borderRadius:'var(--r)',fontSize:10,lineHeight:1.45,minWidth:0}},
    h('div',{style:{fontWeight:700,fontSize:11}},label),
    h('div',{style:{color:'var(--t2)',marginTop:2}},STATUS_LABELS[status]||status),
    d&&h('div',{style:{color:'var(--t3)',marginTop:2}},fmtWhen(d.fecha)+(d.comentario?' · '+d.comentario:''))
  );
}
function StoredVersion({version}){
  const c=version?.snapshot?.calc||{},cot=version?.snapshot?.cot||{};
  return h('div',{style:{marginTop:10}},
    h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:6}},
      [['Venta total',fmt(c.ventaTotal)],['Costo total',fmt(c.costoTotalCIVA)],['Utilidad neta',fmt(c.utilNeta)],['Margen neto',pctS(c.margenNeto)],['Unidades',String(c.unidades??0)]]
        .map(([l,v])=>h('div',{key:l,style:{padding:8,border:'1px solid var(--b2)',borderRadius:'var(--r)'}},
          h('div',{style:{fontSize:9,color:'var(--t3)'}},l),h('div',{style:{fontSize:12,fontWeight:700,marginTop:2}},v)
        ))
    ),
    h('details',{style:{marginTop:8}},
      h('summary',{style:{cursor:'pointer',minHeight:40,fontSize:11,fontWeight:700}},'Detalle de versión · solo lectura'),
      h('div',{style:{fontSize:10,color:'var(--t2)',lineHeight:1.5,marginTop:5}},
        'Folio: '+(cot.folio||'—')+' · Motor: '+(version.snapshot?.engineRef||'—')+' · Integridad: '+(version.integrity||'—')
      ),
      h('div',{style:{marginTop:7}},
        (cot.partidas||[]).filter(p=>p?.activo).map(p=>h('div',{key:p.id,style:{fontSize:10,padding:'6px 0',borderBottom:'1px solid var(--b3)'}},
          p.id+' · '+[p.marca,p.modelo,p.version].filter(Boolean).join(' ')+' · '+(p.cantidad||0)+' unidad(es)'
        ))
      )
    )
  );
}

export default function AuthorizationDecision2027({item,inboxItems,projects,user,readOnly=false,onRefresh,onClose}){
  const [observation,setObservation]=useState('');
  const [busy,setBusy]=useState(false);
  const [showVersion,setShowVersion]=useState(false);
  if(!item)return null;
  const project=(projects||[]).find(p=>p.id===item.project_id);
  const isOffer=item.type==='validar_oferta_financiera'||item.type==='aprobar_oferta';
  const isLegacyOffer=isOffer&&item.data?.approvalPolicy!=='santiago-only-v2';
  const version=isOffer?quoteVersions2027.get(user,item.data?.quoteUid,item.data?.versionNumber).data:null;
  const integrity=isOffer&&version?verifyFrozenVersion2027(version):null;
  const line=authorizationLine2027({
    projectId:item.project_id,quoteUid:item.data?.quoteUid,versionNumber:item.data?.versionNumber,inboxItems
  });
  const current=isCurrentAuthorizationItem2027(item,inboxItems);
  const permission=canAuthorizationActorDecide2027({actor:user,item,runtime:'demo',viewAs:readOnly?{email:'view-as'}:null});
  const canDecide=!readOnly&&current&&permission.ok&&(!isOffer||integrity?.ok);
  const blocker=isOffer?authorizationBlockingReason2027({
    projectId:item.project_id,quoteUid:item.data?.quoteUid,versionNumber:item.data?.versionNumber,inboxItems
  }):'';
  const decide=async decision=>{
    if(!canDecide||busy)return;
    if((decision==='rechazado'||decision==='cambios_solicitados')&&!observation.trim()){
      alert('La observación es obligatoria para devolver o rechazar.');
      return;
    }
    setBusy(true);
    try{
      await authorizationAction2027('decide',{itemId:item.id,decision,observation:observation.trim()});
      setObservation('');
      await onRefresh?.();
    }catch(e){alert(e?.message||String(e));}
    finally{setBusy(false);}
  };
  const openPdf=()=>{
    if(!version?.snapshot?.pdfClienteHtml)return;
    openPrint(version.snapshot.pdfClienteHtml,('Cotizacion '+(version.snapshot?.cot?.folio||project?.name||'')+' V'+version.number).trim());
  };

  return h('div',{className:'card',style:{marginBottom:14,border:'1px solid var(--b1)',padding:12}},
    h('div',{style:{display:'flex',justifyContent:'space-between',gap:8,alignItems:'flex-start',flexWrap:'wrap'}},
      h('div',{style:{minWidth:0}},
        h('div',{style:{fontSize:14,fontWeight:700}},item.title||'Decisión DF-001'),
        h('div',{style:{fontSize:10,color:'var(--t2)',marginTop:3,lineHeight:1.45}},
          (project?.name||item.data?.proyectoNombre||'Proyecto')+' · '+(project?.numLicitacion||item.data?.folio||'Sin número')+' · '+(item.data?.sociedad||project?.company||'Sin sociedad')+
          (isOffer?' · V'+item.data.versionNumber:'')+' · '+fmtWhen(item.data?.frozenAt||item.created_at)
        )
      ),
      h('button',{onClick:onClose,style:{minHeight:40}},'Cerrar')
    ),
    isOffer&&h('div',{style:{marginTop:10}},
      h('div',{style:{fontSize:11,fontWeight:700}},'Resumen de la versión congelada'),
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:6,marginTop:6}},
        [['Venta total',fmt(item.data?.ventaTotal)],['Venta s/IVA',fmt(item.data?.ventaSIVA)],['Utilidad neta',fmt(item.data?.utilNeta)],['Margen neto',pctS(item.data?.margenNeto)],['Unidades',String(item.data?.unidades??0)]]
          .map(([l,v])=>h('div',{key:l,style:{padding:7,border:'1px solid var(--b2)',borderRadius:'var(--r)'}},h('div',{style:{fontSize:9,color:'var(--t3)'}},l),h('strong',{style:{fontSize:11}},v)))
      ),
      h('div',{style:{fontSize:10,color:Number(item.data?.missingCostsCount)>0?'var(--amber)':'var(--t3)',marginTop:6}},
        'Costos pendientes: '+String(item.data?.missingCostsCount||0)+(item.data?.missingCostsLabels?.length?' · '+item.data.missingCostsLabels.join(', '):'')
      ),
      h('div',{style:{fontSize:10,color:integrity?.ok?'var(--green)':'var(--red)',fontWeight:700,marginTop:6}},
        integrity?.ok?'Integridad verificada':'La versión congelada difiere del motor actual o fue alterada'
      ),
      h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}},
        h('button',{onClick:openPdf,disabled:!version?.snapshot?.pdfClienteHtml,style:{minHeight:42}},'Ver PDF V'+item.data.versionNumber),
        h('button',{onClick:()=>setShowVersion(x=>!x),style:{minHeight:42}},showVersion?'Ocultar versión':'Abrir versión')
      ),
      showVersion&&h(StoredVersion,{version})
    ),
    h('div',{style:{marginTop:12}},
      h('div',{style:{fontSize:11,fontWeight:700,marginBottom:6}},'Línea de autorizaciones'),
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:6}},
        h(Step,{label:'Participación · Santiago',item:line.participation?.item,fallback:line.participation?.state}),
        isLegacyOffer&&h(Step,{label:'Histórico · Validación financiera',item:line.mau,fallback:'pendiente'}),
        isOffer&&h(Step,{label:'Aprobación · Santiago',item:line.santiago,fallback:'pendiente'}),
        isLegacyOffer&&h(Step,{label:'Histórico · Aprobación adicional',item:line.thiago,fallback:'pendiente'})
      )
    ),
    blocker&&h('div',{style:{fontSize:11,color:'var(--amber)',fontWeight:700,marginTop:10}},'Qué impide continuar: '+blocker),
    !current&&h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:8}},'Esta solicitud ya no admite decisión: el ciclo terminó o fue sustituido.'),
    readOnly&&h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:8}},'Ver como es solo lectura.'),
    !readOnly&&!permission.ok&&h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:8}},'No puedes decidir: '+permission.error+'.'),
    canDecide&&h('div',{style:{position:'sticky',bottom:0,background:'var(--bg1)',paddingTop:10,marginTop:10,borderTop:'1px solid var(--b2)',zIndex:10}},
      h('textarea',{value:observation,onChange:e=>setObservation(e.target.value),rows:2,placeholder:'Observación (obligatoria al devolver o rechazar)',style:{resize:'vertical',marginBottom:7}}),
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))',gap:6}},
        h('button',{className:'bp',disabled:busy,onClick:()=>decide('aprobado'),style:{minHeight:46}},'Aprobar'),
        h('button',{disabled:busy,onClick:()=>decide('cambios_solicitados'),style:{minHeight:46}},'Devolver para corrección'),
        h('button',{disabled:busy,onClick:()=>decide('rechazado'),style:{minHeight:46}},'Rechazar')
      )
    )
  );
}
