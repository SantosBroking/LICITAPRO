// LP-2027-PKG-03 — contratos compartidos DEV-007/008.
// Capa pura: no descarga contenido ni toca Drive/Storage.
const allowedKinds=new Set(['storage','drive','legacy_base64','pdf_generado']);
const evidenceKinds=new Set(['factura_cliente','factura_proveedor','comprobante_cobro','comprobante_pago','contrato','fianza']);

export function getDocumentSource(ref={}){
  const kind=allowedKinds.has(ref.kind)?ref.kind:'storage';
  const accessible=ref.accessible===true||ref.accessible===false?ref.accessible:'no_verificado';
  return {
    kind,
    id:ref.id??ref.fileId??ref.path??null,
    sociedad:ref.sociedad??null,
    accessible,
    ...(accessible===false&&ref.accessibilityReason?{accessibilityReason:String(ref.accessibilityReason)}:{}),
    openUrl:accessible===false?null:(ref.openUrl??null),
  };
}

export function getProjectDossier(project={},deps={},user={}){
  if(typeof deps.getProjectDossier==='function') return deps.getProjectDossier(project,user);
  const docs=Array.isArray(deps.documents)?deps.documents:[];
  const requirements=Array.isArray(deps.requirements)?deps.requirements:[];
  return {projectId:project.id??null,stages:deps.stages??[],documents:docs,requirements};
}

export function getDocumentEvidence(project={},kind,deps={},user={}){
  if(!evidenceKinds.has(kind)) return {available:false,reason:'Tipo de evidencia no soportado',items:[]};
  if(typeof deps.getDocumentEvidence==='function') return deps.getDocumentEvidence(project,kind,user);
  const rows=(deps.evidence||[]).filter(x=>x.kind===kind&&(x.projectId==null||x.projectId===project.id));
  if(!rows.length) return {available:false,reason:'No disponible',items:[]};
  return {available:true,items:rows.map(x=>({
    docRef:x.docRef??x.id??null,
    source:getDocumentSource(x.source||x),
    fecha:x.fecha??null,
    validado:x.validado===true,
  }))};
}
