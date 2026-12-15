// LP-2027-DEV-003A/003B — cotizador vigente + versiones congeladas admin-only en Preview.
import { h, useState } from '../lib/core.js';
import CotizacionTab from './Cotizacion.js';
import { calcCotizacion } from '../lib/calc.js';
import { getPermissions } from '../lib/permissions.js';
import { buildQuoteSummary2027 } from '../lib/commercial2027.js';
import { buildFreezePreview2027, verifyFrozenVersion2027, preserveQuoteVersionMetadata2027 } from '../lib/quote_version_model2027.js';
import { quoteVersions2027, canUseQuoteVersions2027 } from '../lib/quote_versions2027.js';
import { authorizationAction2027 } from '../lib/supabase.js';
import {
  authorizationRuleForProject2027, participationAuthorizationState2027, offerAuthorizationState2027,
  authorizationLine2027, authorizationBlockingReason2027, presentationRecorded2027
} from '../lib/authorization_workflow2027.js';
import { authorizersConfigured2027, AUTHORIZERS_DEPENDENCY_2027 } from '../lib/authorizers2027.js';
import { fmt, pctS } from '../lib/utils.js';
import {
  printCotizacionCliente, buildCotizacionClienteHTML, openPrint,
  printResumenInterno, printResumenRetornos
} from '../lib/pdf_export.js';
import { AIAnalyzerButton } from '../ui/AIAnalyzerButton.js';

const TAB_LINKS=[
  ['partidas','Partidas'],['equipo','Equipo'],['servicios','Servicios'],
  ['extras','Retornos y fianzas'],['finanzas','Finanzas'],['agente','Agente Claude']
];
const SUMMARY_ROWS=[
  ['Venta total','ventaTotal',fmt],['Venta sin IVA','ventaSIVA',fmt],['IVA','ivaVenta',fmt],
  ['Costo total c/IVA','costoTotalCIVA',fmt],['Utilidad bruta','utilBruta',fmt],['Utilidad neta','utilNeta',fmt],
  ['Margen','margen',pctS],['Margen neto','margenNeto',pctS],['Retornos','totalRetornos',fmt],
  ['Fianzas','totalFianzas',fmt],['Unidades','unidades',v=>String(v??0)]
];


const EMISSION_CONDITION_TEMPLATES=[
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

function EmissionPreflightModal({cot,project,config,onCancel,onConfirm}){
  const [draft,setDraft]=useState(()=>({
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
  return h('div',{style:{position:'fixed',inset:0,zIndex:10000,background:'rgba(0,0,0,.48)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}},
    h('div',{className:'card',style:{width:'min(900px,100%)',maxHeight:'90vh',overflowY:'auto',padding:18,boxShadow:'0 20px 60px rgba(0,0,0,.25)'}},
      h('div',{style:{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start',marginBottom:14}},
        h('div',null,
          h('div',{style:{fontSize:16,fontWeight:700}},'Antes de generar la cotización'),
          h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:3}},'Completa destino, vigencia y condiciones que aparecerán en el PDF. Se guardan en este borrador.')
        ),
        h('button',{onClick:onCancel,style:{minHeight:40}},'×')
      ),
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
        h('button',{className:'bp',onClick:()=>onConfirm(draft),style:{minHeight:44}},'Generar cotización')
      )
    )
  );
}

function shortDate(v){
  if(!v)return '—';
  try{return new Date(v).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'});}
  catch(e){return String(v);}
}
function bytesLabel(text){
  const n=new TextEncoder().encode(String(text||'')).length;
  return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
}
function ReadonlyRows({title,rows,render}){
  const list=Array.isArray(rows)?rows:[];
  return h('details',{className:'card',open:false,style:{marginBottom:8}},
    h('summary',{style:{cursor:'pointer',minHeight:44,fontSize:12,fontWeight:700,display:'flex',alignItems:'center'}},title+' · '+list.length),
    list.length===0
      ? h('div',{style:{fontSize:11,color:'var(--t3)',padding:'4px 0 8px'}},'Sin registros')
      : h('div',{className:'tbl-scroll',style:{overflowX:'auto'}},
          h('table',{style:{fontSize:10,minWidth:520}},
            h('tbody',null,list.map((row,i)=>h('tr',{key:row?.id||i,style:{borderTop:'.5px solid var(--b3)'}},
              h('td',{style:{padding:'7px 5px',width:34,color:'var(--t3)'}},String(i+1)),
              h('td',{style:{padding:'7px 5px',whiteSpace:'pre-wrap',lineHeight:1.4}},render(row))
            )))
          )
        )
  );
}
function StoredSummary({calc}){
  return h('div',{className:'card'},
    h('div',{style:{fontSize:13,fontWeight:700,marginBottom:4}},'Resumen congelado'),
    h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:8}},'Valores guardados en snapshot.calc — no recalculados para mostrarlos'),
    SUMMARY_ROWS.map(([label,key,format])=>h('div',{key,style:{display:'flex',justifyContent:'space-between',gap:8,padding:'6px 0',borderBottom:'.5px solid var(--b3)',fontSize:11}},
      h('span',{style:{color:'var(--t2)'}},label),h('strong',null,format(calc?.[key]))
    ))
  );
}

export default function QuoteWorkspace2027({
  kind,record,project,projects=[],companies=[],config,user,onSaveConfig,inboxItems=[],onInboxRefresh,
  onUpdateProject,onUpdateStandalone,onLink,onNav,onBack
}){
  if(!getPermissions(user).isAdmin) return h('div',{className:'card',style:{padding:18}},'No autorizado');

  const standalone=kind==='standalone';
  const source=standalone?record:project;
  if(!source) return h('div',{className:'card',style:{padding:18}},'Cotización no encontrada');

  const cot=standalone?record.cotizacion:(project.cotizacion||{});
  const [activeTab,setActiveTab]=useState('partidas');
  const [linkProjectId,setLinkProjectId]=useState('');
  const [analysisMsg,setAnalysisMsg]=useState('');
  const [freezeNote,setFreezeNote]=useState('');
  const [freezeBusy,setFreezeBusy]=useState(false);
  const [selectedVersion,setSelectedVersion]=useState(null);
  const [versionRefresh,setVersionRefresh]=useState(0);
  const [authBusy,setAuthBusy]=useState(false);
  const [presentationNote,setPresentationNote]=useState('');
  const [emissionOpen,setEmissionOpen]=useState(false);
  const summary=buildQuoteSummary2027(cot);
  const society=standalone?(record.sociedad||'Sin clasificar'):(project.company||project.empresaLicitante||'Sin clasificar');
  const title=standalone?(record.clienteNombre||'Cotización independiente'):(project.name||project.id);
  const companyObj=(companies||[]).find(c=>c.name===society)||null;
  const linkedProject=standalone&&record.linkedProjectId?(projects||[]).find(p=>p.id===record.linkedProjectId):null;
  const versionsEnabled=canUseQuoteVersions2027(user);
  void versionRefresh;
  const versions=(versionsEnabled&&cot?.quoteUid)?(quoteVersions2027.list(user,cot.quoteUid).data||[]):[];
  const latestVersion=versions.length?versions[versions.length-1]:null;
  const freezePreview=versionsEnabled?buildFreezePreview2027(cot):null;
  const authConfigured=authorizersConfigured2027();
  const authRule=standalone?{applies:false,message:'Sin regla de autorización aprobada para este tipo de operación.'}:authorizationRuleForProject2027(project);
  const participation=project?participationAuthorizationState2027(project.id,inboxItems):{state:'no_solicitada'};
  const authStateLabel=s=>({
    no_solicitada:'No solicitada',en_validacion_financiera:'En validación financiera',en_aprobacion:'En aprobación',
    autorizada_para_presentacion:'Autorizada para presentación',devuelta:'Devuelta',rechazada:'Rechazada',sustituida:'Sustituida'
  }[s]||s||'—');

  const memoryProject=standalone?{
    id:'standalone:'+record.id,name:title,dependencia:record.clienteNombre||'',company:record.sociedad||'',
    empresaLicitante:record.sociedad||'',cotizacion:cot,montoEstimado:0,docs:[],activity:[],firmas:[],ordenesCompra:[]
  }:project;

  const persistDraft=async(nextCot,nextHistory)=>{
    if(standalone){
      const patch={cotizacion:nextCot};
      if(nextHistory) patch.history=nextHistory;
      return onUpdateStandalone&&onUpdateStandalone(record.id,patch);
    }
    const finalCot=nextHistory?{...nextCot,history:nextHistory}:nextCot;
    return onUpdateProject&&onUpdateProject({...project,cotizacion:finalCot});
  };

  const updateFromCotizador=updated=>{
    const nextCot=preserveQuoteVersionMetadata2027(cot,updated?.cotizacion||{});
    if(standalone) onUpdateStandalone&&onUpdateStandalone(record.id,{cotizacion:nextCot});
    else onUpdateProject&&onUpdateProject({...updated,cotizacion:nextCot});
  };

  const printPdf=()=>setEmissionOpen(true);
  const confirmEmission=async emission=>{
    const nextCot={...cot,...emission,condicionesLista:(emission.condicionesLista||[]).map(x=>({...x}))};
    await Promise.resolve(persistDraft(nextCot));
    setEmissionOpen(false);
    const calc=calcCotizacion(nextCot);
    const emissionProject={
      ...memoryProject,
      dependencia:nextCot.dependenciaCotizacion||memoryProject.dependencia,
      nivelGobierno:nextCot.nivelGobiernoCotizacion||memoryProject.nivelGobierno,
      municipio:nextCot.municipio||memoryProject.municipio,
      cotizacion:nextCot,
    };
    await printCotizacionCliente({project:emissionProject,cot:nextCot,calc,config,companyObj});
  };

  const freezeVersion=async()=>{
    if(!versionsEnabled||freezeBusy)return;
    setFreezeBusy(true);
    try{
      const result=await quoteVersions2027.freeze(user,{
        cot,note:freezeNote,config,companyObj,
        buildPdf:async({cot:frozenCot,calc})=>buildCotizacionClienteHTML({
          project:{...memoryProject,cotizacion:frozenCot},cot:frozenCot,calc,config,companyObj
        })
      });
      if(!result.ok){alert(result.error);return;}
      await Promise.resolve(persistDraft(result.draftCot));
      setFreezeNote('');
      setSelectedVersion(result.data.number);
      setVersionRefresh(x=>x+1);
    }catch(e){alert('No se pudo congelar: '+(e?.message||e));}
    finally{setFreezeBusy(false);}
  };

  const requestOfferAuthorization=async version=>{
    if(!authRule.applies||!authConfigured||authBusy)return;
    setAuthBusy(true);
    try{
      await authorizationAction2027('request_offer',{
        projectId:project.id,quoteUid:version.quoteUid,versionNumber:version.number,versionIntegrity:version.integrity
      });
      await onInboxRefresh?.();
    }catch(e){alert(e?.message||String(e));}
    finally{setAuthBusy(false);}
  };

  const registerPresentation=async version=>{
    if(!authRule.applies||!authConfigured||authBusy)return;
    setAuthBusy(true);
    try{
      const result=await authorizationAction2027('register_presentation',{
        projectId:project.id,quoteUid:version.quoteUid,versionNumber:version.number,versionIntegrity:version.integrity,note:presentationNote.trim()
      });
      if(result?.project) await Promise.resolve(onUpdateProject?.(result.project));
      setPresentationNote('');
      await onInboxRefresh?.();
    }catch(e){alert(e?.message||String(e));}
    finally{setAuthBusy(false);}
  };

  const restoreDraft=async(version)=>{
    const currentHistory=standalone?(record.history||[]):(cot.history||[]);
    const r=quoteVersions2027.draftFrom(user,{
      quoteUid:version.quoteUid,number:version.number,currentCot:cot,currentHistory
    });
    if(!r.ok){alert(r.error);return;}
    if(r.data.discarded){
      const ok=confirm('El borrador actual contiene cambios no congelados. Se guardará una copia en history[] antes de reemplazarlo por '+version.label+'. ¿Continuar?');
      if(!ok)return;
    }
    await Promise.resolve(persistDraft(r.data.draft,r.data.history));
    setSelectedVersion(null);
    setVersionRefresh(x=>x+1);
  };

  if(selectedVersion!=null&&versionsEnabled&&cot?.quoteUid){
    const vr=quoteVersions2027.get(user,cot.quoteUid,selectedVersion);
    const version=vr.data;
    if(!version) return h('div',null,h('button',{onClick:()=>setSelectedVersion(null)},'← Borrador'),h('div',{className:'card'},vr.error||'Versión no encontrada'));
    const integrity=verifyFrozenVersion2027(version);
    const vc=version.snapshot?.cot||{};
    const offerState=authRule.applies?offerAuthorizationState2027(version.quoteUid,version.number,inboxItems):{state:'no_solicitada'};
    const authLine=authRule.applies?authorizationLine2027({projectId:project.id,quoteUid:version.quoteUid,versionNumber:version.number,inboxItems}):null;
    const blocker=authRule.applies?authorizationBlockingReason2027({projectId:project.id,quoteUid:version.quoteUid,versionNumber:version.number,inboxItems}):authRule.message;
    const presented=authRule.applies?presentationRecorded2027(project,version.quoteUid,version.number,version.integrity):false;
    const canRequest=authRule.applies&&authConfigured&&participation.state==='autorizada'&&offerState.state==='no_solicitada';
    const canPresent=authRule.applies&&authConfigured&&offerState.state==='autorizada_para_presentacion'&&!presented;
    const openFrozenPdf=()=>openPrint(version.snapshot?.pdfClienteHtml||'',('Cotizacion '+(vc.folio||title)+' '+version.label).trim());
    return h('div',null,
      h('div',{style:{display:'flex',justifyContent:'space-between',gap:8,alignItems:'flex-start',flexWrap:'wrap',marginBottom:12}},
        h('div',null,
          h('button',{onClick:()=>setSelectedVersion(null),style:{minHeight:40,marginBottom:6}},'← Borrador editable'),
          h('div',{className:'page-title'},(vc.folio||'Sin folio')+' · '+version.label),
          h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:3}},'Versión congelada — solo lectura · '+shortDate(version.frozenAt)+' · '+version.frozenBy)
        ),
        h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},
          h('button',{className:'bp',onClick:openFrozenPdf,style:{minHeight:44}},'Ver PDF de '+version.label),
          h('button',{onClick:()=>printResumenRetornos({project:memoryProject,cot:vc,calc:version.snapshot.calc,companyObj:version.snapshot?.pdfContext?.companyObj}),style:{minHeight:44}},'Resumen retornos · regenerado'),
          h('button',{onClick:()=>printResumenInterno({project:memoryProject,cot:vc,calc:version.snapshot.calc,companyObj:version.snapshot?.pdfContext?.companyObj}),style:{minHeight:44}},'Resumen interno · regenerado')
        )
      ),
      !integrity.ok&&h('div',{style:{padding:'12px 14px',marginBottom:12,border:'1px solid var(--red-border)',background:'var(--red-bg)',color:'var(--red)',borderRadius:'var(--r)',fontSize:12,fontWeight:700}},integrity.alert),
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:12,alignItems:'start'}},
        h('div',null,
          h(StoredSummary,{calc:version.snapshot.calc}),
          h('div',{className:'card',style:{marginTop:12,fontSize:11,lineHeight:1.55}},
            h('div',{style:{fontWeight:700,marginBottom:6}},'Trazabilidad'),
            h('div',null,'Nota: '+(version.note||'—')),
            h('div',null,'Basada en: '+(version.basedOn?('V'+version.basedOn):'borrador original')),
            h('div',null,'Integridad: '+version.integrity),
            h('div',null,'Motor: '+version.snapshot.engineRef),
            h('div',null,'HTML congelado: '+bytesLabel(version.snapshot.pdfClienteHtml)),
            h('div',{style:{marginTop:7}},'Congelada: sí'),
            h('div',null,'Autorización: '+(authRule.applies?authStateLabel(offerState.state):'Sin regla aprobada')),
            h('div',null,'Presentada: '+(presented?'sí':'no registrada'))
          ),
          h('div',{className:'card',style:{marginTop:12,fontSize:11,lineHeight:1.5}},
            h('div',{style:{fontWeight:700,marginBottom:6}},'DF-001 · '+(authRule.applies?'Licitación pública':'No aplica')),
            !authRule.applies&&h('div',{style:{color:'var(--t2)'}},authRule.message),
            authRule.applies&&h('div',null,
              h('div',null,'Participación · Santiago: '+participation.state),
              h('div',null,'Validación financiera · Mau: '+(authLine?.mau?.status||'pendiente')),
              h('div',null,'Aprobación · Santiago: '+(authLine?.santiago?.status||'pendiente')),
              h('div',null,'Aprobación · Thiago: '+(authLine?.thiago?.status||'pendiente')),
              blocker&&h('div',{style:{marginTop:6,color:'var(--amber)',fontWeight:700}},'Qué impide continuar: '+blocker),
              !authConfigured&&h('div',{style:{marginTop:6,color:'var(--t3)'}},AUTHORIZERS_DEPENDENCY_2027),
              canRequest&&h('button',{className:'bp',disabled:authBusy,onClick:()=>requestOfferAuthorization(version),style:{width:'100%',minHeight:44,marginTop:8}},'Solicitar autorizaciones de '+version.label),
              canPresent&&h('div',{style:{marginTop:8}},
                h('textarea',{value:presentationNote,onChange:e=>setPresentationNote(e.target.value),rows:2,placeholder:'Nota de presentación (opcional)',style:{resize:'vertical',marginBottom:6}}),
                h('button',{className:'bp',disabled:authBusy,onClick:()=>registerPresentation(version),style:{width:'100%',minHeight:44}},'Registrar presentación')
              )
            )
          )
        ),
        h('div',null,
          h(ReadonlyRows,{title:'Partidas',rows:vc.partidas,render:p=>[p.id,[p.marca,p.modelo,p.version,p.ano].filter(Boolean).join(' '),'Cant. '+(p.cantidad||0),'Costo '+fmt(p.costoMSMS||0),'Modo '+(p.modoPrecio||'—'),'Techo '+fmt(p.techo||0),'Utilidad objetivo '+fmt(p.utilidadDeseada||0)].join(' · ')}),
          h(ReadonlyRows,{title:'Equipo',rows:vc.equipo,render:e=>[[e.nombre,e.marca,e.modelo].filter(Boolean).join(' '),'Costo '+fmt(e.costoConIVA||0),'Cantidad global '+(e.cantidadGlobal||0),'Usar '+(e.usar?'sí':'no')].join(' · ')}),
          h(ReadonlyRows,{title:'Servicios',rows:vc.servicios,render:s=>[[s.nombre,s.descripcion].filter(Boolean).join(' — '),'Cant. '+(s.cantidad||0),'Costo '+fmt(s.costoUnitario||0),'P. propuesto '+fmt(s.precioUnitario||0)].join(' · ')}),
          h(ReadonlyRows,{title:'Retornos',rows:vc.retornos,render:r=>[[r.nombre,r.concepto].filter(Boolean).join(' '),(r.base||'—'),String(r.valor??0),'Activo '+(r.activo?'sí':'no')].join(' · ')}),
          h(ReadonlyRows,{title:'Fianzas',rows:vc.fianzas,render:f=>[[f.nombre,f.concepto].filter(Boolean).join(' '),(f.base||'—'),String(f.valor??0),'Activo '+(f.activo?'sí':'no')].join(' · ')})
        )
      ),
      h('div',{className:'card',style:{marginTop:12}},
        h('div',{style:{fontSize:12,fontWeight:700,marginBottom:5}},'Crear borrador desde '+version.label),
        h('div',{style:{fontSize:11,color:'var(--t2)',marginBottom:8}},'Reemplaza el borrador editable. Si hay cambios sin congelar, se preservan en history[] antes del reemplazo. La versión congelada no se modifica.'),
        h('button',{onClick:()=>restoreDraft(version),style:{minHeight:44}},'Crear borrador desde '+version.label)
      )
    );
  }

  return h('div',null,
    emissionOpen&&h(EmissionPreflightModal,{cot,project:memoryProject,config,onCancel:()=>setEmissionOpen(false),onConfirm:confirmEmission}),
    h('div',{style:{position:'sticky',top:0,zIndex:20,background:'var(--bg3)',paddingBottom:10}},
      h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10,flexWrap:'wrap'}},
        h('div',null,
          h('button',{onClick:onBack,style:{fontSize:11,minHeight:40,marginBottom:6}},'← Comercial'),
          h('div',{className:'page-title'},cot.folio||'Sin folio'),
          h('div',{style:{fontSize:12,color:'var(--t2)',marginTop:3}},title+' · '+society+' · '+(standalone?(record.linkedProjectId?'Vinculada':'Independiente'):'Vinculada')),
          h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:3}},'Borrador editable · etiqueta '+(cot.version||'V1')+(cot.quoteUid?' · identidad '+cot.quoteUid.slice(0,8):' · quoteUid se asigna al primer congelamiento'))
        ),
        h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},
          h('button',{onClick:printPdf,style:{minHeight:44}},'Generar PDF del borrador'),
          !standalone&&h('button',{onClick:()=>onNav('project_detail',project.id,'resumen'),style:{minHeight:44}},'Analizador de bases'),
          standalone&&h(AIAnalyzerButton,{config,tipo:'bases',label:'Analizador de bases',onResult:r=>{
            const n=[r?.objetoLicitacion,r?.dependencia,r?.numeroLicitacion].filter(Boolean).join(' · ');
            setAnalysisMsg(n?'Análisis disponible: '+n:'Análisis completado; no se aplicó a ningún proyecto.');
          }})
        )
      ),
      analysisMsg&&h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:6}},analysisMsg),
      h('div',{style:{display:'flex',gap:5,overflowX:'auto',marginTop:10,paddingBottom:3}},
        TAB_LINKS.map(([id,label])=>h('button',{key:id,className:activeTab===id?'bp':'',onClick:()=>setActiveTab(id),style:{fontSize:11,minHeight:40,whiteSpace:'nowrap'}},label))
      )
    ),

    standalone&&!record.linkedProjectId&&h('div',{className:'card',style:{marginBottom:12}},
      h('div',{style:{fontSize:13,fontWeight:600,marginBottom:10}},'Datos de la cotización independiente'),
      h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}},
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Cliente',
          h('input',{value:record.clienteNombre||'',onChange:e=>onUpdateStandalone(record.id,{clienteNombre:e.target.value}),style:{marginTop:4}})
        ),
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Sociedad',
          h('select',{value:record.sociedad||'',onChange:e=>onUpdateStandalone(record.id,{sociedad:e.target.value}),style:{marginTop:4}},
            h('option',{value:''},'— Seleccionar —'),h('option',{value:'BROKING'},'BROKING'),h('option',{value:'SATHRI'},'SATHRI')
          )
        )
      ),
      h('label',{style:{fontSize:11,color:'var(--t2)'}},'Notas del cliente',
        h('textarea',{value:record.clienteNotas||'',onChange:e=>onUpdateStandalone(record.id,{clienteNotas:e.target.value}),rows:2,style:{marginTop:4,resize:'vertical'}})
      )
    ),

    standalone&&record.linkedProjectId&&h('div',{className:'card',style:{marginBottom:12,fontSize:12}},
      'Vinculada a ',linkedProject?h('button',{onClick:()=>onNav('project_detail',linkedProject.id,'cotizacion')},linkedProject.name||linkedProject.id):record.linkedProjectId,
      ' · el registro independiente quedó en solo lectura.'
    ),

    h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(270px,340px)',gap:12,alignItems:'start'}},
      h('div',{style:{minWidth:0}},
        !standalone||!record.linkedProjectId
          ? h(CotizacionTab,{project:memoryProject,onUpdate:updateFromCotizador,activeTab,setActiveTab,config,onSaveConfig,user})
          : h('div',{className:'card',style:{padding:18,color:'var(--t2)'}},'Esta cotización ya está vinculada. Edítala desde el proyecto.')
      ),
      h('div',{style:{minWidth:0}},
        h('details',{className:'card',open:true,style:{position:'sticky',top:76,bottom:8}},
          h('summary',{style:{fontSize:13,fontWeight:700,minHeight:44,cursor:'pointer'}},'Resumen del borrador'),
          h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:8}},'Resultado del motor vigente (calc.js)'),
          SUMMARY_ROWS.map(([label,key,format])=>h('div',{key,style:{display:'flex',justifyContent:'space-between',gap:8,padding:'6px 0',borderBottom:'.5px solid var(--b3)',fontSize:11}},
            h('span',{style:{color:'var(--t2)'}},label),h('strong',null,format(summary.values[key]))
          )),
          h('div',{style:{marginTop:10,fontSize:11,fontWeight:700}},'Costos pendientes · '+summary.missingCosts.length),
          summary.missingCosts.length===0
            ? h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:4}},'Ninguno')
            : summary.missingCosts.map(m=>h('button',{key:m.key,onClick:()=>setActiveTab(m.sourceType==='service'?'servicios':'equipo'),style:{width:'100%',textAlign:'left',fontSize:10,padding:'6px 8px',marginTop:4}},m.name+' · '+m.error))
        ),

        versionsEnabled&&h('div',{className:'card',style:{marginTop:12}},
          h('div',{style:{fontSize:13,fontWeight:700,marginBottom:5}},'Versiones congeladas'),
          h('div',{style:{fontSize:10,color:'var(--t2)',lineHeight:1.4,marginBottom:9}},'Congelar ≠ autorizar ≠ presentar. El borrador continúa editable después del congelamiento.'),
          h('div',{style:{fontSize:11,marginBottom:6}},'Antes de congelar: '+SUMMARY_ROWS.slice(0,3).map(([label,key,format])=>label+' '+format(freezePreview?.calc?.[key])).join(' · ')),
          h('div',{style:{fontSize:10,color:(freezePreview?.missingCosts||[]).length?'var(--amber)':'var(--t3)',marginBottom:4}},'Costos pendientes: '+String((freezePreview?.missingCosts||[]).length)+' — no bloquean el congelamiento'),
          freezePreview?.commercialValidation&&h('div',{style:{fontSize:10,color:freezePreview.commercialValidation.ok?'var(--green)':'var(--amber)',marginBottom:8}},'Desglose comercial: '+(freezePreview.commercialValidation.ok?'válido':'requiere atención · '+(freezePreview.commercialValidation.errors||[]).join(' · '))),
          h('textarea',{value:freezeNote,onChange:e=>setFreezeNote(e.target.value),rows:2,placeholder:'Nota opcional de esta versión',style:{resize:'vertical',marginBottom:7}}),
          h('button',{className:'bp',onClick:freezeVersion,disabled:freezeBusy,style:{width:'100%',minHeight:44}},freezeBusy?'Congelando…':'Congelar versión'),
          h('div',{style:{marginTop:10,borderTop:'1px solid var(--b2)',paddingTop:8}},
            versions.length===0?h('div',{style:{fontSize:10,color:'var(--t3)'}},'Sin versiones congeladas'):
            [...versions].reverse().map(v=>{
              const state=authRule.applies?offerAuthorizationState2027(v.quoteUid,v.number,inboxItems):{state:'no_solicitada'};
              const shown=authRule.applies?authStateLabel(state.state):'Sin regla aprobada';
              const wasPresented=authRule.applies?presentationRecorded2027(project,v.quoteUid,v.number,v.integrity):false;
              return h('button',{key:v.number,onClick:()=>setSelectedVersion(v.number),style:{width:'100%',textAlign:'left',padding:'7px 8px',marginBottom:5,minHeight:44}},
                h('div',{style:{fontSize:11,fontWeight:700}},v.label+' · '+shortDate(v.frozenAt)),
                h('div',{style:{fontSize:9.5,color:'var(--t2)',marginTop:2}},(v.frozenBy||'—')+' · basada en '+(v.basedOn?'V'+v.basedOn:'borrador')+' · '+(v.note||'sin nota')),
                h('div',{style:{fontSize:9,color:'var(--t3)',marginTop:2}},'Congelada · '+shown+(wasPresented?' · Presentada':'')+' · '+v.integrity.slice(0,12)+'…')
              );
            })
          )
        ),

        h('div',{className:'card',style:{marginTop:12,fontSize:11,lineHeight:1.5}},
          h('div',{style:{fontWeight:700,marginBottom:5}},'Autorizaciones DF-001'),
          !authRule.applies&&h('div',{style:{color:'var(--t2)'}},authRule.message),
          authRule.applies&&h('div',null,
            h('div',null,'Participación: Santiago · '+participation.state),
            h('div',null,'Validación financiera oferta definitiva: Mau'),
            h('div',null,'Aprobación oferta definitiva: Santiago'),
            h('div',null,'Aprobación independiente oferta definitiva: Thiago'),
            h('div',{style:{marginTop:6,color:'var(--t2)'}},'Congelar una versión no autoriza ni presenta. Solicita el ciclo desde la versión congelada.')
          ),
          authRule.applies&&!authConfigured&&h('div',{style:{marginTop:6,color:'var(--t3)'}},AUTHORIZERS_DEPENDENCY_2027)
        ),
        standalone&&!record.linkedProjectId&&h('div',{className:'card',style:{marginTop:12}},
          h('div',{style:{fontSize:12,fontWeight:700,marginBottom:6}},'Vincular a proyecto'),
          h('select',{value:linkProjectId,onChange:e=>setLinkProjectId(e.target.value),style:{marginBottom:8}},
            h('option',{value:''},'— Seleccionar proyecto —'),
            (projects||[]).map(p=>h('option',{key:p.id,value:p.id},(p.name||p.id)+' · '+(p.company||'Sin sociedad')))
          ),
          h('button',{className:'bp',disabled:!linkProjectId,onClick:()=>onLink&&onLink(record.id,linkProjectId),style:{width:'100%',minHeight:44}},'Vincular a proyecto'),
          h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:6}},'No se permite desvincular en 003A/003B.')
        )
      )
    )
  );
}
