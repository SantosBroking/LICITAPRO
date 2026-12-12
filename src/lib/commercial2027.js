// LP-2027-DEV-003A — clasificación comercial de solo lectura.
import { PROJECT_GROUPS } from './project_groups.js';
import { daysUntilAt } from './date_alerts.js';

export const COMMERCIAL_OPERATION_TYPES=Object.freeze(['Licitación pública','Venta privada','Compra interna','Otro','Sin tipo']);
const KEY_DATES=Object.freeze([
  ['Aclaraciones','fechaAclaraciones'],
  ['Propuesta','fechaPropuesta'],
  ['Fallo','fechaFallo'],
]);

export function commercialOperationType(project){
  const value=typeof project?.tipoOperacion==='string'?project.tipoOperacion.trim():'';
  return value||'Sin tipo';
}

export function projectHasQuote2027(project){
  const cot=project?.cotizacion;
  if(!cot||typeof cot!=='object') return false;
  if(typeof cot.folio==='string'&&cot.folio.trim()) return true;
  return Array.isArray(cot.partidas)&&cot.partidas.some(p=>p?.activo===true&&Number(p?.cantidad)>0);
}

export function nextCommercialKeyDate2027(project,now=new Date()){
  return KEY_DATES
    .map(([label,field])=>({label,field,date:project?.[field]||'',days:project?.[field]?daysUntilAt(project[field],now):null}))
    .filter(x=>x.date&&x.days!==null&&x.days>=0)
    .sort((a,b)=>a.days-b.days)[0]||null;
}

export function classifyCommercial2027(projects=[],now=new Date()){
  const list=Array.isArray(projects)?projects:[];
  const opportunities=list.filter(p=>PROJECT_GROUPS.proyecciones.includes(p?.status));
  const tenders=list.filter(p=>commercialOperationType(p)==='Licitación pública'&&p?.tipoOperacion==='Licitación pública');
  const projectQuotes=list.filter(projectHasQuote2027).map(project=>({
    kind:'project',
    projectId:project.id,
    projectName:project.name||project.id,
    society:project.company||project.empresaLicitante||null,
    folio:project.cotizacion?.folio||'Sin folio',
    cotizacion:project.cotizacion,
  }));
  return {opportunities,tenders,projectQuotes};
}
