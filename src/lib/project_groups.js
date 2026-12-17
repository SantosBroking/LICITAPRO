// LP-2027-DEV-002 iteración 2 — extracción literal de GRUPOS desde Projects.js.
export const PROJECT_GROUPS = Object.freeze({
  proyecciones: Object.freeze(['prospecto','analisis','preparacion','aclaraciones','presentada','evaluacion']),
  nuestros: Object.freeze(['ganada','contrato','entrega','facturado','cobrado']),
  cerradas: Object.freeze(['perdida','cancelada']),
});

export function projectInGroup(project, group) {
  return !!project && !!PROJECT_GROUPS[group] && PROJECT_GROUPS[group].includes(project.status);
}
