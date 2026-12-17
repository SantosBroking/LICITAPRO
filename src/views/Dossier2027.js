// LP-2027-DEV-007 — superficie compacta de Expediente.
import {h,useMemo,useState} from '../lib/core.js';
import {buildProjectDossier2027} from '../lib/dossier2027.js';
import {docsFixtureData2027} from '../demo/fixtures_docs2027.js';
import CorporateDocs2027 from './CorporateDocs2027.js';
import {RUNTIME} from '../lib/runtime.js';
import {stage1SurfaceState2027,STAGE1_LATER_MESSAGE} from '../lib/release_stage1_2027.js';

const stateLabel=s=>({
 requerido:'Requerido',localizado:'Localizado',pendiente_revision:'Pendiente revisión',
 validado:'Validado',vencido:'Vencido',faltante:'Faltante',no_aplicable:'No aplicable'
}[s]||s);

export default function Dossier2027({project,companies=[],user}){
 const fixture=useMemo(()=>docsFixtureData2027(),[]);
 const demo=String(project?.id||'').startsWith('demo-');
 const projected=demo?{...project,docs:[...(project.docs||[]),...fixture.documents]}:project;
 const [requirements,setRequirements]=useState(demo?fixture.requirements:[]);
 const dossier=buildProjectDossier2027(projected,{requirements},user);
 const canWrite=user?.role==='admin';
 const linksDeferred=stage1SurfaceState2027('document_links_new',RUNTIME).deferred;
 const transition=(id,estado)=>{
   if(!canWrite)return;
   setRequirements(rows=>rows.map(r=>r.id===id?{...r,estado,changedBy:user.email||user.name||'admin',changedAt:new Date().toISOString(),
     ...(estado==='validado'?{validatedBy:user.email||user.name||'admin',validatedAt:new Date().toISOString(),observation:'Validado en Preview'}:{}),
     ...(estado==='no_aplicable'?{reason:'Marcado no aplicable en Preview'}:{})}:r));
 };
 return h('div',null,
  h('div',{className:'card',style:{marginBottom:12}},
   h('div',{style:{fontSize:15,fontWeight:700}},'Expediente · capa de control'),
   linksDeferred&&h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:4}},'Vínculos y requisitos nuevos: '+STAGE1_LATER_MESSAGE+'. Los documentos ya existentes siguen disponibles.'),
   h('div',{style:{fontSize:10,color:'var(--t2)',marginTop:4}},'No es una segunda base documental. Los documentos se referencian; no se copian.'),
   h('div',{className:'grid-4',style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:8,marginTop:10}},
    h('div',null,h('strong',null,dossier.missing.length),h('div',{style:{fontSize:10,color:'var(--t2)'}},'Qué falta / revisar')),
    h('div',null,h('strong',null,dossier.requirements.length),h('div',{style:{fontSize:10,color:'var(--t2)'}},'Requisitos controlados')),
    h('div',null,h('strong',null,dossier.stages.reduce((s,x)=>s+x.documents.length,0)),h('div',{style:{fontSize:10,color:'var(--t2)'}},'Referencias documentales'))
   )
  ),
  dossier.stages.map(stage=>h('div',{key:stage.id,className:'card',style:{marginBottom:10}},
   h('div',{style:{fontSize:12,fontWeight:700,marginBottom:7}},stage.label+' · '+stage.documents.length+' docs · '+stage.requirements.length+' req.'),
   !stage.documents.length&&!stage.requirements.length&&h('div',{style:{fontSize:10,color:'var(--t3)'}},'Sin registros en esta etapa.'),
   stage.documents.map(d=>h('div',{key:'d-'+d.id,style:{padding:'8px 0',borderTop:'1px solid var(--b2)',fontSize:11}},
    h('div',{style:{fontWeight:600}},d.name),
    h('div',{style:{color:'var(--t2)',marginTop:2}},d.category+' · Fuente: '+d.source.kind+' · '+(d.source.accessible===false?'Inaccesible':d.source.accessible==='no_verificado'?'Acceso no verificado':'Accesible')),
    d.sensitive&&h('div',{style:{color:'var(--red)',fontWeight:700,marginTop:3}},'Referencia sensible bloqueada; contenido no mostrado'),
    d.source.accessible===false&&d.source.accessibilityReason&&h('div',{style:{color:'var(--amber)',marginTop:3}},d.source.accessibilityReason),
    !d.sensitive&&d.source.openUrl&&h('a',{href:d.source.openUrl,target:'_blank',rel:'noreferrer',style:{display:'inline-flex',alignItems:'center',minHeight:44,marginTop:5}},'Abrir original')
   )),
   stage.requirements.map(r=>h('div',{key:'r-'+r.id,style:{padding:'8px 0',borderTop:'1px solid var(--b2)',fontSize:11}},
    h('div',{style:{display:'flex',gap:6,justifyContent:'space-between',flexWrap:'wrap'}},
     h('strong',null,r.description),
     h('span',null,stateLabel(r.estado))
    ),
    h('div',{style:{color:'var(--t2)',marginTop:2}},'Responsable: '+(r.responsable||r.changedBy||'No asignado')+(r.vigencia_hasta?' · Vigencia: '+r.vigencia_hasta:'')),
    canWrite&&h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',marginTop:6}},
      r.estado==='localizado'&&h('button',{style:{minHeight:44},onClick:()=>transition(r.id,'pendiente_revision')},'Enviar a revisión'),
      r.estado!=='validado'&&h('button',{style:{minHeight:44},onClick:()=>transition(r.id,'validado')},'Validar'),
      r.estado!=='no_aplicable'&&h('button',{style:{minHeight:44},onClick:()=>transition(r.id,'no_aplicable')},'No aplicable')
    )
   ))
  )),
  h(CorporateDocs2027,{companies,sociedad:project.company||project.empresaLicitante||'BROKING',manifest:demo?fixture.corporateManifest:{}})
 );
}
