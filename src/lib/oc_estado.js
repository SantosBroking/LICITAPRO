import {OC_LABEL_V2} from './oc_v2.js';
// LP-2027-DEV-002 — helpers puros extraídos de Projects.js.
export function inboxFirmaDeOC(oc, inboxItems=[]) {
  return (inboxItems||[]).find(i =>
    (i.data && i.data.ocId === oc.id) ||
    (i.data && !i.data.ocId && i.data.documentoFolio === oc.folio)
  );
}

export function ocAprobada(oc, context={}) {
  if(oc.ocStateV2)return ['confirmada','en_expediente'].includes(oc.ocStateV2);
  const firmas=context.projectFirmas||[];
  const inbox=context.inboxItems||[];
  if (firmas.some(f => f.ocId===oc.id && (f.estatus==='en_firma' || f.estatus==='en_visto' || f.estatus==='completado'))) return true;
  const item=inboxFirmaDeOC(oc,inbox);
  if (!item) return false;
  if (['aprobado','cerrado'].includes(item.status)) return true;
  if (item.data && ['firmado','visto_final'].includes(item.data.firmaStatus)) return true;
  return false;
}

export function enFlujoOC(oc, context={}) {
  if(oc.ocStateV2)return oc.ocStateV2==='firma'?oc:undefined;
  const firmas=context.projectFirmas||[];
  const inbox=context.inboxItems||[];
  const legacy=firmas.find(f => f.ocId===oc.id && f.estatus!=='completado');
  if (legacy) return legacy;
  const item=inboxFirmaDeOC(oc,inbox);
  if (!item) return undefined;
  if (['pendiente','en_revision','cambios_solicitados'].includes(item.status)) return item;
  if (item.data && item.data.firmaStatus==='pendiente_firma') return item;
  return undefined;
}

export function ocRequiereFirma(oc) { return oc.requiereFirma !== false; }

export function estadoOperativoOC(oc, context={}) {
  if(oc.ocStateV2)return ({borrador:'borrador',firma:'en_firma',confirmada:'firmada',en_expediente:'archivada_expediente',cancelada:'cancelada',sustituida:'sustituida'})[oc.ocStateV2]||'por_confirmar';
  if (oc.estadoOperativo==='cancelada') return 'cancelada';
  if (ocAprobada(oc,context)) return 'firmada';
  if (enFlujoOC(oc,context)) return 'en_firma';
  if (oc.estadoOperativo) return oc.estadoOperativo;
  return 'emitida';
}

export function estadoFirmaOC(oc, context={}) {
  if(oc.ocStateV2)return ({borrador:'Sin enviar',firma:'Pendiente',confirmada:'Firmada',en_expediente:'Firmada',cancelada:'—',sustituida:'—'})[oc.ocStateV2]||'Por confirmar';
  if (estadoOperativoOC(oc,context)==='cancelada') return '—';
  if (!ocRequiereFirma(oc)) return 'No requerida';
  if (ocAprobada(oc,context)) return 'Firmada';
  if (enFlujoOC(oc,context)) return 'Pendiente';
  return 'Sin enviar';
}

export function estadoExpedienteOC(oc, context={}) {
  if(oc.ocStateV2)return oc.ocStateV2==='en_expediente'?'En expediente':['cancelada','sustituida'].includes(oc.ocStateV2)?'—':'Pendiente';
  const e=estadoOperativoOC(oc,context);
  if (e==='archivada_expediente' || e==='firmada') return 'En expediente';
  if (e==='cancelada') return '—';
  return 'Pendiente';
}

export function ocEsPendiente(oc, context={}) {
  const e=estadoOperativoOC(oc,context);
  if (['firmada','archivada_expediente','cancelada','sustituida'].includes(e)) return false;
  if (e==='en_firma') return false;
  return true;
}
