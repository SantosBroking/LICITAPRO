// LP-2027-DEV-002 iteración 2 — métricas existentes del Dashboard, sin reglas nuevas.
import { FINAL_STATUS } from './constants.js';

export const DASHBOARD_WON_STATUSES = Object.freeze(['ganada','contrato','entrega','facturado','cobrado']);

export function getDashboardMetrics(projects=[], vehicles=[]) {
  const list=Array.isArray(projects)?projects:[];
  const units=Array.isArray(vehicles)?vehicles:[];
  const activeProjects=list.filter(p=>!FINAL_STATUS.includes(p.status));
  const wonProjects=list.filter(p=>DASHBOARD_WON_STATUSES.includes(p.status));
  const lostProjects=list.filter(p=>p.status==='perdida');
  const competingProjects=activeProjects.filter(p=>!DASHBOARD_WON_STATUSES.includes(p.status));
  const pipelineAmount=wonProjects.reduce((s,p)=>s+(p.montoEstimado||0),0);
  const inProcessAmount=competingProjects.reduce((s,p)=>s+(p.montoEstimado||0),0);
  const totalVehicles=units.length;
  const unbilledVehicles=units.filter(v=>!v.facturaGobierno?.folio).length;
  const decidedCount=wonProjects.length+lostProjects.length;
  const conversionRate=decidedCount>0?Math.round(wonProjects.length/decidedCount*100):0;
  return {
    activeProjects,wonProjects,lostProjects,competingProjects,
    pipelineAmount,inProcessAmount,totalVehicles,unbilledVehicles,
    decidedCount,conversionRate,
  };
}
