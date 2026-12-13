// LP-2027-DEV-004 — selector puro de Main Page. No inventa datos.
import { STATUSES } from './constants.js';
import { projectSociety } from './navigation2027.js';

const missing='Dato no disponible';
const field=(value,source)=>({value:value===undefined||value===null||value===''?missing:value,source});

export function buildProjectOverviewBasic2027(project={}){
  const society=projectSociety(project);
  const status=STATUSES.find(s=>s.id===project.status);
  const history=Array.isArray(project.statusHistory)?project.statusHistory:[];
  const lastStatus=history.length?history[history.length-1]:null;
  const clientParts=[project.dependencia,project.municipio,project.nivelGobierno].filter(Boolean);
  const objectParts=[project.description||project.name,project.numLicitacion,project.tipoProcedimiento].filter(Boolean);
  return {
    society:field(society||'Sin clasificar','projectSociety(project)'),
    client:field(clientParts.length?clientParts.join(' · '):null,'project.dependencia + municipio + nivelGobierno'),
    object:field(objectParts.length?objectParts.join(' · '):null,'project.description || project.name + numLicitacion + tipoProcedimiento'),
    responsible:field(project.responsable,'project.responsable'),
    contractual:{
      status:field(status?.label||project.status,'STATUSES(project.status)'),
      contractDate:field(project.fechaContrato,'project.fechaContrato'),
      lastChange:field(lastStatus?.date||lastStatus?.fecha||lastStatus?.createdAt,'project.statusHistory[last]'),
    },
  };
}
