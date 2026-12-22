// LP-2027-QA-04A / R-03 — guard conservador de overrides de Economía.
// Hasta que exista un diseño explícito de "revisor financiero", un usuario con
// role='empleado' NO puede quedar con economics_read=true ni economics_write=true.
// Se valida el ESTADO RESULTANTE (rol + overrides después del cambio), de modo que
// tampoco se puede degradar a empleado a alguien que conserva un override true.
// No crea rol, tabla ni capability nueva (QA-D5b sigue pendiente).
export const EMPLOYEE_ECONOMICS_BLOCKED_2027 =
  'Economía no puede otorgarse a usuarios con rol Empleado (QA-04A / R-03). Quita primero el permiso de Economía o asigna rol Admin.';

export function resolveEconomicsOverrideState2027(current = {}, changes = {}) {
  const pick = key => Object.prototype.hasOwnProperty.call(changes, key) && changes[key] !== undefined ? changes[key] : (current[key] ?? null);
  return { role: pick('role'), economics_read: pick('economics_read'), economics_write: pick('economics_write') };
}

export function validateEconomicsOverride2027(current = {}, changes = {}) {
  const next = resolveEconomicsOverrideState2027(current, changes);
  if (next.role === 'empleado' && (next.economics_read === true || next.economics_write === true)) {
    return { ok:false, error:EMPLOYEE_ECONOMICS_BLOCKED_2027, next };
  }
  return { ok:true, next };
}
