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
  if (isDemo) return true;
  try { return storage?.getItem('lp_nav') === '2027'; }
  catch(e) { return false; }
}

export function projectSociety(project) {
  const raw=[project?.company,project?.empresaLicitante]
    .map(v=>typeof v==='string'?v.trim().toUpperCase():'')
    .filter(Boolean);
  const recognized=raw.filter(v=>v==='BROKING'||v==='SATHRI');
  if (!recognized.length) return null;
  if (raw.some(v=>v!=='BROKING'&&v!=='SATHRI')) return null;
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
  return list.filter(v=>allowed.has(v.projectId));
}
