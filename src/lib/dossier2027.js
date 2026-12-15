// LP-2027-DEV-007 — expediente como capa de control; no repositorio.
import {sourceFromProjectDoc2027,isSensitiveDocumentRef2027} from './doc_sources2027.js';

export const DOSSIER_STAGES_2027=Object.freeze([
 ['comercial_licitacion','Comercial y licitación'],
 ['contratacion','Contratación'],
 ['garantias_fianzas','Garantías y fianzas'],
 ['abastecimiento','Abastecimiento'],
 ['ejecucion','Ejecución'],
 ['entregas','Entregas'],
 ['facturacion_cobranza','Facturación y cobranza'],
 ['cierre_documental','Cierre documental'],
 ['sin_etapa','Sin etapa'],
]);

const CATEGORY_STAGE=new Map([
 ['Bases','comercial_licitacion'],['Convocatoria','comercial_licitacion'],['Propuesta técnica','comercial_licitacion'],['Propuesta económica','comercial_licitacion'],['Fallo','comercial_licitacion'],
 ['Contrato','contratacion'],
 ['Fianzas','garantias_fianzas'],['Garantías','garantias_fianzas'],
 ['Órdenes de compra','abastecimiento'],['Factura proveedor','abastecimiento'],['Facturas proveedor/origen','abastecimiento'],
 ['Evidencia de recepción','abastecimiento'],
 ['Ejecución','ejecucion'],
 ['Comprobantes de entrega','entregas'],['Acta de entrega','entregas'],
 ['Facturas','facturacion_cobranza'],['Comprobante de cobro','facturacion_cobranza'],
 ['Cierre','cierre_documental'],
]);
export function dossierStageForCategory2027(category){return CATEGORY_STAGE.get(category)||'sin_etapa';}

function canSeeDoc(doc,user){
 if(user?.role==='admin')return true;
 const cat=String(doc.category||'');
 // Conserva el criterio actual: documentos financieros estratégicos no se amplían.
 if(['Facturas','Comprobante de cobro'].includes(cat))return false;
 return true;
}

export function buildProjectDossier2027(project={},deps={},user={}){
 const sociedad=project.company||project.empresaLicitante||null;
 const docs=(project.docs||[]).filter(d=>canSeeDoc(d,user)).map(d=>({
   id:d.id||null,name:d.name||d.fileName||'Documento',category:d.category||'Otro',
   etapa:dossierStageForCategory2027(d.category),source:sourceFromProjectDoc2027(d,sociedad),
   sensitive:isSensitiveDocumentRef2027(d),date:d.date||d.uploadDate||null
 }));
 const reqs=Array.isArray(deps.requirements)?deps.requirements:[];
 const latest=new Map();
 for(const r of reqs.filter(r=>!r.subjectId||r.subjectId===project.id)){
   const old=latest.get(r.id); if(!old||String(r.changedAt||'')>String(old.changedAt||''))latest.set(r.id,r);
 }
 const requirements=[...latest.values()];
 return {
   projectId:project.id||null,
   stages:DOSSIER_STAGES_2027.map(([id,label])=>({id,label,documents:docs.filter(d=>d.etapa===id),requirements:requirements.filter(r=>(r.etapa||'sin_etapa')===id)})),
   missing:requirements.filter(r=>['faltante','pendiente_revision','vencido'].includes(r.estado)),
   requirements
 };
}

export function dedupeDocumentLinks2027(links=[]){
 const out=[];const seen=new Set();
 for(const x of links){
  const k=[x.source_kind,x.source_ref,x.subject_type,x.subject_id,x.estado||'vinculado'].join('|');
  if(!seen.has(k)){seen.add(k);out.push(x);}
 }
 return out;
}
