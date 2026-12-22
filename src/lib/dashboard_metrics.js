// LP-V2 B1 — única fuente para indicadores comerciales (V-12 aprobado).
import { CANONICAL_GROUPS, canonicalProjectGroup, isMetricRecord } from './project_groups.js';
export const DASHBOARD_WON_STATUSES=Object.freeze(['ganadas','ejecucion','cobradas','cerradas'].flatMap(g=>CANONICAL_GROUPS[g]));
export const KPI_DEFINITIONS=Object.freeze({
  pipeline:'Oportunidades activas aún no adjudicadas; suma de montos estimados. Excluye pruebas y archivados.',
  won:'Fallo favorable y estados posteriores, incluidas cerradas. Monto adjudicado registrado; si falta, monto estimado identificado como tal.',
  conversion:'Ganadas ÷ (ganadas + perdidas); excluye canceladas. Mismo universo y periodo de selección.',
  execution:'Proyectos en entrega o facturados.',
  active:'Pipeline, adjudicadas y en ejecución; excluye cobradas, cerradas, perdidas, canceladas y pruebas.'
});
function amount(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;}
function sum(ps,field){return ps.reduce((s,p)=>s+(amount(p[field])??0),0);}
function awardAmount(p){return amount(p.montoAdjudicado)??amount(p.montoEstimado)??0;}
export function getDashboardMetrics(projects=[],vehicles=[]){
  const list=(Array.isArray(projects)?projects:[]).filter(isMetricRecord);
  const units=(Array.isArray(vehicles)?vehicles:[]).filter(isMetricRecord);
  const groups=Object.fromEntries([...Object.keys(CANONICAL_GROUPS),'sin_clasificar'].map(k=>[k,[]]));
  for(const p of list)groups[canonicalProjectGroup(p)].push(p);
  const competingProjects=groups.pipeline,wonProjects=[...groups.ganadas,...groups.ejecucion,...groups.cobradas,...groups.cerradas];
  const activeProjects=list.filter(p=>['pipeline','ganadas','ejecucion'].includes(canonicalProjectGroup(p)));
  const lostProjects=groups.perdidas,decidedCount=wonProjects.length+lostProjects.length;
  const pipelineAmount=sum(competingProjects,'montoEstimado');
  const wonAmount=wonProjects.reduce((s,p)=>s+awardAmount(p),0);
  const wonEstimatedCount=wonProjects.filter(p=>amount(p.montoAdjudicado)===null).length;
  return {projects:list,groups,activeProjects,wonProjects,lostProjects,competingProjects,
    pipelineAmount,wonAmount,wonEstimatedCount,inProcessAmount:pipelineAmount,
    executionAmount:groups.ejecucion.reduce((s,p)=>s+awardAmount(p),0),
    activeAmount:sum(activeProjects,'montoEstimado'),lostAmount:sum(lostProjects,'montoEstimado'),
    totalVehicles:units.length,unbilledVehicles:units.filter(v=>!v.facturaGobierno?.folio).length,
    decidedCount,conversionRate:decidedCount>0?Math.round(wonProjects.length/decidedCount*100):0};
}
