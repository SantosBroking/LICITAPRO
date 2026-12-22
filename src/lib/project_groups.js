// LP-2027-DEV-002 iteración 2 — extracción literal de GRUPOS desde Projects.js.
export const PROJECT_GROUPS = Object.freeze({
  proyecciones: Object.freeze(['prospecto','analisis','preparacion','aclaraciones','presentada','evaluacion']),
  nuestros: Object.freeze(['ganada','contrato','entrega','facturado','cobrado']),
  cerradas: Object.freeze(['cerrado','perdida','cancelada']),
});

export function projectInGroup(project, group) {
  return !!project && !!PROJECT_GROUPS[group] && PROJECT_GROUPS[group].includes(project.status);
}

// B1: clasificación E-02/V-12 aprobada; no cambia las claves almacenadas.
export const CANONICAL_GROUPS=Object.freeze({
  pipeline:PROJECT_GROUPS.proyecciones,
  ganadas:Object.freeze(['ganada','contrato']),
  ejecucion:Object.freeze(['entrega','facturado']),
  cobradas:Object.freeze(['cobrado']),
  cerradas:Object.freeze(['cerrado']),
  perdidas:Object.freeze(['perdida']),
  canceladas:Object.freeze(['cancelada'])
});
export function isMetricRecord(p){return !!p&&p.es_prueba!==true&&p.archived!==true;}
export function canonicalProjectGroup(p){
  return Object.keys(CANONICAL_GROUPS).find(k=>CANONICAL_GROUPS[k].includes(p?.status))||'sin_clasificar';
}
