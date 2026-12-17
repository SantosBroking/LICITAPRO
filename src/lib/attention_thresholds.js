// LP-2027-DEV-002 iteración 2 — umbrales conservados solo como decisión pendiente.
// PENDIENTE DE DECISIÓN — Santiago
// C1: enabled:false. Estos valores NO clasifican operaciones como detenidas.
export const ATTENTION_THRESHOLDS = Object.freeze({
  enabled:false,
  label:'PENDIENTE DE DECISIÓN — Santiago',
  stalledFlowDays:5,
  staleActivityDays:14,
});
