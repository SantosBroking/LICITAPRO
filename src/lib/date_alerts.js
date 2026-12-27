// LP-2027-DEV-002 — regla del Dashboard extraída sin cambiar comportamiento.
import {STATUSES} from './constants.js';
import { alertLevel, daysUntil } from './utils.js';
import { businessDaysUntil } from './business_dates.js';

export const PROJECT_DATE_FIELDS = Object.freeze([
  ['Aclaraciones','fechaAclaraciones'],
  ['Propuesta','fechaPropuesta'],
  ['Fallo','fechaFallo'],
  ['Contrato','fechaContrato'],
]);

export function daysUntilAt(date, now) {
  if (!date) return null;
  return businessDaysUntil(date,now);
}

export function alertLevelAt(date, now) {
  if (!date) return null;
  const d = daysUntilAt(date, now);
  if (d === null) return null;
  if (d < 0 || d <= 3) return 'r';
  if (d <= 7) return 'y';
  return null;
}

export function getProjectDateAlerts(project, options={}) {
  const descartadas = project?.alertasDescartadas || [];
  const fixedNow = Object.prototype.hasOwnProperty.call(options,'now') ? options.now : null;
  const getLevel = fixedNow === null ? alertLevel : d => alertLevelAt(d,fixedNow);
  const getDays = fixedNow === null ? daysUntil : d => daysUntilAt(d,fixedNow);
  const out=[];
  PROJECT_DATE_FIELDS.forEach(([label,field]) => {
    const date=project?.[field];
    const level=getLevel(date);
    const key=label+'|'+date;
    if (level && !descartadas.includes(key)) out.push({label,field,date,level,days:getDays(date),project});
  });
  return out;
}

// Solo se omiten hitos acreditados por un avance explícito.
const milestoneStatus={fechaAclaraciones:'aclaraciones',fechaPropuesta:'presentada',fechaFallo:'ganada',fechaContrato:'contrato'};
const ranks=new Map(STATUSES.map(({id},i)=>[id,i]));
export function pendingMilestone(project,field){
  return !(ranks.get(project.status)>=ranks.get(milestoneStatus[field]));
}
