// LP-2027-DEV-001 — mapa puro de navegación 2027.
export const NAV_2027_MAIN = Object.freeze([
  { id:'dashboard', label:'Inicio', icon:'' },
  { id:'work', label:'Mi trabajo', icon:'' },
  { id:'commercial', label:'Comercial', icon:'' },
  { id:'projects', label:'Proyectos', icon:'' },
  { id:'inventory', label:'Inventario', icon:'' },
  { id:'catalog', label:'Catálogo', icon:'' },
  { id:'companies', label:'Directorio', icon:'' },
]);

export const NAV_2027_ADMIN = Object.freeze([
  { id:'reports', label:'Reportes', icon:'' },
  { id:'settings', label:'Configuración', icon:'' },
  { id:'audit', label:'Bitácora', icon:'' },
]);

export const NAV_2027_MOBILE = Object.freeze([
  { id:'dashboard', label:'Inicio', icon:'' },
  { id:'work', label:'Trabajo', icon:'' },
  { id:'commercial', label:'Comercial', icon:'' },
  { id:'projects', label:'Proyectos', icon:'' },
  { id:'more', label:'Más', icon:'' },
]);

export const SOCIETY_OPTIONS = Object.freeze(['Global','BROKING','SATHRI','Sin clasificar']);

export function isNavigation2027Enabled(isDemo, storage) {
  // REL-01 / D-1: Etapa 1 publica la navegación 2027.
  return true;
}

function normalizeSociety2027(value){
  const v=typeof value==='string'?value.trim().toUpperCase():'';
  if(v==='SATHRI') return 'SATHRI';
  if(v==='BROKING'||v.startsWith('BROKING AND BRANDS GROUP')) return 'BROKING';
  return null;
}

export function projectSociety(project) {
  // Con roles explícitos se filtra por gestora. La licitante y la emisora son independientes.
  if(project?.companyManagerIdV2||project?.companyBidderIdV2)return normalizeSociety2027(project.company);
  const raw=[project?.company,project?.empresaLicitante]
    .map(v=>typeof v==='string'?v.trim().toUpperCase():'')
    .filter(Boolean);
  const recognized=raw.map(normalizeSociety2027).filter(Boolean);
  if (!recognized.length) return null;
  if (raw.some(v=>normalizeSociety2027(v)===null)) return null;
  return new Set(recognized).size===1 ? recognized[0] : null;
}

export function filterProjectsBySociety(projects, society) {
  const list=Array.isArray(projects)?projects:[];
  if (!society || society==='Global') return list;
  if (society==='Sin clasificar') return list.filter(p=>projectSociety(p)===null);
  if (!SOCIETY_OPTIONS.includes(society)) return list;
  return list.filter(p=>projectSociety(p)===society);
}

export function filterVehiclesBySociety(vehicles, projects, society) {
  const list=Array.isArray(vehicles)?vehicles:[];
  if (!society || society==='Global') return list;
  const allowed=new Set(filterProjectsBySociety(projects,society).map(p=>p.id));
  return list.filter(v=>allowed.has(v.projectId)||(!v.projectId&&v.sociedadRecepcion===society));
}
