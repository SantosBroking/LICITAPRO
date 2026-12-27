const SUPA_URL = 'https://lzogvusabogzitwnlttb.supabase.co';
const SUPA_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx6b2d2dXNhYm9neml0d25sdHRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyNjY0NDEsImV4cCI6MjA5NTg0MjQ0MX0.IbX6NCBOOMdl9CAjn82GlOlIpRgolLZf_kLso35UK58';
const WORKSPACE_ID = '31daca2f-17ff-4ce1-83ca-99e2b31094b7';

// Fase 3F-1 — CONSOLIDACIÓN de límite de funciones Vercel Hobby (12/12,
// ver blueprint 3A y diagnóstico 3F): api/save-vehicle.js se fusionó AQUÍ,
// dentro de api/save-project.js, como archivo separado. La lógica interna
// de cada uno NO CAMBIÓ -- es exactamente la misma de Fase 2E3C
// (proyecto) y 2E3D (vehículo), solo movida a una función interna cada
// una. Mismas garantías de siempre: sanitizeProjectUpdateForRole /
// sanitizeVehicleUpdateForRole se reutilizan TAL CUAL, sin ningún cambio,
// preservando cotización financiera, costoMSMS, montoGanar, utilidad,
// margen, retornos, fianzas, flujo, ocCondiciones, ordenesCompra con
// costos internos, docs internos (proyecto) y precioUnitario/precioTotal/
// iva/facturaAgencia/Intermedia/Gobierno (vehículo) -- todo ya cubierto
// por el diseño existente de esas funciones, sin tocarlas.
//
// Dispatch por `entity` en el body -- EXPLÍCITO y OBLIGATORIO, sin
// fallback "si no viene entity, asume project". Decisión de diseño:
// cliente y servidor se despliegan atómicamente en el mismo build de
// Vercel (monorepo, mismo commit) -- nunca existe una ventana real donde
// un cliente viejo (sin `entity`) le hable a este servidor nuevo. Un
// fallback aquí no resolvería ningún caso real, y sí introduciría un
// camino de "adivinar la intención" que podría enrutar mal una escritura
// por accidente (ej. un payload de vehículo mal formado tratado como
// intento de guardar un proyecto). Explícito y sin fallback es más seguro.
//
//   { entity: "project", payload: { ...project } }
//   { entity: "vehicle", payload: { ...vehicle } }
module.exports = async function handler(req, res) {
  if (process.env.VERCEL_ENV !== 'production') {
    return res.status(503).json({ ok:false, error:'Deshabilitado fuera de producción' });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok:false, error:'Método no permitido' });

  const token = (req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ ok:false, error:'Falta sesión' });

  let authUser;
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/user`, { headers:{ apikey:SUPA_ANON_KEY, Authorization:`Bearer ${token}` } });
    if (!r.ok) return res.status(401).json({ ok:false, error:'Sesión inválida o expirada' });
    authUser = await r.json();
  } catch(e) { return res.status(401).json({ ok:false, error:'No se pudo verificar la sesión' }); }

  let profile;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/user_profiles?id=eq.${authUser.id}&select=email,name,role,active,economics_read,economics_write`,
      { headers:{ apikey:SUPA_ANON_KEY, Authorization:`Bearer ${token}` } });
    if (!r.ok) return res.status(403).json({ ok:false, error:'No se pudo verificar el perfil' });
    const rows = await r.json();
    profile = rows && rows[0];
  } catch(e) { return res.status(403).json({ ok:false, error:'No se pudo verificar el perfil' }); }
  if (!profile) return res.status(403).json({ ok:false, error:'No existe un perfil para este usuario' });
  if (!profile.active) return res.status(403).json({ ok:false, error:'Cuenta inactiva' });
  if (profile.role !== 'admin' && profile.role !== 'empleado') {
    return res.status(403).json({ ok:false, error:'Rol no reconocido' });
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return res.status(500).json({ ok:false, error:'No se puede procesar la solicitud' });

  const {economicsUserV2}=await import('../src/lib/economics_access_v2.js');
  const appUser = economicsUserV2({ ...profile,id:authUser.id, email: profile.email || authUser.email || '', name: profile.name || '' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch(e) { body = null; } }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ ok:false, error:'Falta el cuerpo de la solicitud' });
  }

  if (body.entity === 'vehicle') return handleSaveVehicle(res, appUser, serviceKey, body.payload);
  if (body.entity === 'project') return handleSaveProject(res, appUser, serviceKey, body.payload, body.expected_updated_at);
  return res.status(400).json({ ok:false, error:'Falta entity ("project" o "vehicle") en la solicitud' });
};

// Fase 2E3C (sin cambios de lógica) — endpoint de ESCRITURA server-side
// para `projects`, con merge contra la base real.
async function handleSaveProject(res, appUser, serviceKey, incomingProject, expectedUpdatedAt) {
  if (!incomingProject || typeof incomingProject !== 'object' || Array.isArray(incomingProject)) {
    return res.status(400).json({ ok:false, error:'Falta el objeto de proyecto a guardar' });
  }
  if (!incomingProject.id) return res.status(400).json({ ok:false, error:'Falta id del proyecto' });
  // Metadata de concurrencia es local/HTTP; nunca se persiste dentro de data JSON.
  const incomingClean={...incomingProject};
  delete incomingClean.__serverUpdatedAt;

  let sanitizeProjectUpdateForRole;
  try {
    const mod = await import('../src/lib/data_sanitize.js');
    sanitizeProjectUpdateForRole = mod.sanitizeProjectUpdateForRole;
    if (typeof sanitizeProjectUpdateForRole !== 'function') throw new Error('Export esperado no encontrado');
  } catch(e) {
    console.error('[save-project] No se pudo cargar data_sanitize.js:', e.message);
    return res.status(500).json({ ok:false, error:'No se pudo procesar la sanitización de datos' });
  }

  const restHeaders = { apikey:serviceKey, Authorization:`Bearer ${serviceKey}`, 'X-LP-Audit-Actor':appUser.id };

  // ── Leer el proyecto ACTUAL de la base ANTES de escribir ──
  let originalProject = null;
  let originalUpdatedAt = null;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/projects?id=eq.${encodeURIComponent(incomingProject.id)}&user_id=eq.${WORKSPACE_ID}&select=data,updated_at`, { headers:restHeaders });
    if (!r.ok) return res.status(502).json({ ok:false, error:'No se pudo leer el proyecto actual' });
    const rows = await r.json();
    originalProject = (rows && rows[0] && rows[0].data) || null;
    originalUpdatedAt = (rows && rows[0] && rows[0].updated_at) || null;
    if(originalProject && (!expectedUpdatedAt || expectedUpdatedAt!==originalUpdatedAt)){
      return res.status(409).json({ok:false,code:'PROJECT_VERSION_CONFLICT',error:'El proyecto cambió desde tu última lectura. Recarga antes de guardar.',current_updated_at:originalUpdatedAt});
    }
  } catch(e) {
    console.error('[save-project] Error leyendo proyecto actual:', e.message);
    return res.status(502).json({ ok:false, error:'No se pudo leer el proyecto actual' });
  }

  const originalArchived=originalProject?.archived===true;
  const requestedArchived=incomingClean.archived===true;
  const archiveChanged=originalProject ? originalArchived!==requestedArchived : requestedArchived;
  if(archiveChanged&&appUser.role!=='admin'){
    return res.status(403).json({ok:false,error:'Solo un admin puede archivar o restaurar proyectos'});
  }

  let nuevoProject = sanitizeProjectUpdateForRole(originalProject, incomingClean, appUser);
  const {validateProjectStatusSaveV2,copyStatusEvidenceV2}=await import('../src/lib/project_status_v2.js');
  nuevoProject=copyStatusEvidenceV2(nuevoProject,incomingClean);
  const {copyCompanyRolesV2,companyRolesChangedV2,validateCompanyRolesV2}=await import('../src/lib/company_directory_v2.js');
  nuevoProject=copyCompanyRolesV2(nuevoProject,incomingClean,originalProject,appUser);
  if(companyRolesChangedV2(originalProject,nuevoProject)){
    try{
      const r=await fetch(`${SUPA_URL}/rest/v1/companies?user_id=eq.${WORKSPACE_ID}&select=data`,{headers:restHeaders});
      if(!r.ok)throw Error('Directorio no disponible');
      const guard=validateCompanyRolesV2(originalProject,nuevoProject,(await r.json()).map(x=>x.data));
      if(!guard.ok)return res.status(409).json({ok:false,error:guard.error});
    }catch(e){return res.status(502).json({ok:false,error:'No se pudo validar el Directorio'});}
  }
  // B8: retain previous names on the server; never trust client-supplied history.
  const previousNames=Array.isArray(originalProject?.historicalNamesV2)?originalProject.historicalNamesV2.filter(v=>typeof v==='string'&&v.trim()):[];
  const previousName=typeof originalProject?.name==='string'?originalProject.name.trim():'';
  const currentName=typeof nuevoProject.name==='string'?nuevoProject.name.trim():'';
  const historicalNames=[...new Set([...previousNames,...(previousName&&previousName!==currentName?[previousName]:[])])];
  if(historicalNames.length) nuevoProject.historicalNamesV2=historicalNames;
  else delete nuevoProject.historicalNamesV2;
  // B8: preserve the canonical historical folio, including when absent.
  if(originalProject){
    if(Object.prototype.hasOwnProperty.call(originalProject,'folioProyecto')) nuevoProject.folioProyecto=originalProject.folioProyecto;
    else delete nuevoProject.folioProyecto;
  }
  if(!originalProject){
    try{
      const r=await fetch(`${SUPA_URL}/rest/v1/projects?user_id=eq.${WORKSPACE_ID}&select=folioProyecto:data->>folioProyecto`,{headers:restHeaders});
      if(!r.ok)throw Error('No se pudo consultar folios');
      const rows=await r.json();
      const {generarFolioProyecto,generarFolioCotizacion}=await import('../src/lib/utils.js');
      const provisional=nuevoProject.folioProyecto;
      nuevoProject.folioProyecto=generarFolioProyecto(nuevoProject.company,nuevoProject.tipoOperacion,Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric'}).format(new Date())),rows);
      if(!nuevoProject.cotizacion?.folio||nuevoProject.cotizacion.folio===generarFolioCotizacion(provisional,1)){
        nuevoProject.cotizacion={...(nuevoProject.cotizacion||{}),folio:generarFolioCotizacion(nuevoProject.folioProyecto,1)};
      }
    }catch(e){return res.status(502).json({ok:false,error:'No se pudo asignar el folio del proyecto'});}
  }
  const statusGuard=validateProjectStatusSaveV2(originalProject,nuevoProject,appUser);if(!statusGuard.ok)return res.status(409).json({ok:false,error:statusGuard.error});
  const {validateOCSaveV2,ocSignerCapabilityV2}=await import('../src/lib/oc_v2.js');
  const ocGuard=validateOCSaveV2(originalProject,nuevoProject,{...appUser,ocSigner:ocSignerCapabilityV2(appUser.id,process.env.LP_OC_SIGNER_IDS)});if(!ocGuard.ok)return res.status(409).json({ok:false,error:ocGuard.error});
  if(archiveChanged){
    if(requestedArchived){
      nuevoProject.archived=true;
      nuevoProject.archivedAt=new Date().toISOString();
      nuevoProject.archivedBy=appUser.email||appUser.name||'admin';
      if(!String(nuevoProject.archivedReason||'').trim()) delete nuevoProject.archivedReason;
    }else{
      delete nuevoProject.archived;
      delete nuevoProject.archivedAt;
      delete nuevoProject.archivedBy;
      delete nuevoProject.archivedReason;
    }
  }

  // Desglose comercial: defensa backend adicional. Aunque la UI solo permite
  // editarlo a admin y data_sanitize preserva el valor original para empleado,
  // aquí se aplica una allowlist de storage para impedir que se persistan por
  // accidente costos internos, márgenes, factores u otras llaves no públicas.
  if (nuevoProject?.cotizacion && Object.prototype.hasOwnProperty.call(nuevoProject.cotizacion, 'desgloseComercial')) {
    try {
      const mod = await import('../src/lib/commercial_breakdown.js');
      if (typeof mod.sanitizeCommercialBreakdownForStorage !== 'function') throw new Error('Export esperado no encontrado');
      nuevoProject = {
        ...nuevoProject,
        cotizacion: {
          ...nuevoProject.cotizacion,
          desgloseComercial: mod.sanitizeCommercialBreakdownForStorage(nuevoProject.cotizacion.desgloseComercial),
        },
      };
    } catch (e) {
      console.error('[save-project] No se pudo sanear desglose comercial:', e.message);
      return res.status(500).json({ ok:false, error:'No se pudo procesar el desglose comercial' });
    }
  }

  const saveAt=new Date().toISOString();
  let savedRow=null;
  try {
    if(originalProject){
      const expected=encodeURIComponent(expectedUpdatedAt);
      const r=await fetch(`${SUPA_URL}/rest/v1/projects?id=eq.${encodeURIComponent(incomingProject.id)}&user_id=eq.${WORKSPACE_ID}&updated_at=eq.${expected}&select=data,updated_at`,{
        method:'PATCH',
        headers:{...restHeaders,'Content-Type':'application/json',Prefer:'return=representation'},
        body:JSON.stringify({data:nuevoProject,updated_at:saveAt}),
      });
      if(!r.ok){
        const detalle=await r.text().catch(()=>'');
        console.error('[save-project] Error HTTP al guardar:',r.status,detalle);
        return res.status(502).json({ok:false,error:'No se pudo guardar el proyecto'});
      }
      const rows=await r.json();
      if(!rows?.length){
        return res.status(409).json({ok:false,code:'PROJECT_VERSION_CONFLICT',error:'El proyecto cambió durante el guardado. Recarga antes de reintentar.'});
      }
      savedRow=rows[0];
    } else {
      const r=await fetch(`${SUPA_URL}/rest/v1/projects?on_conflict=id&select=data,updated_at`,{
        method:'POST',
        headers:{...restHeaders,'Content-Type':'application/json',Prefer:'return=representation'},
        body:JSON.stringify({id:incomingProject.id,user_id:WORKSPACE_ID,data:nuevoProject,updated_at:saveAt}),
      });
      if(!r.ok){
        const detalle=await r.text().catch(()=>'');
        if(r.status===409)return res.status(409).json({ok:false,code:'PROJECT_CREATE_CONFLICT',error:'Conflicto al crear proyecto. Recarga y vuelve a intentar.'});
        console.error('[save-project] Error HTTP al crear:',r.status,detalle);
        return res.status(502).json({ok:false,error:'No se pudo guardar el proyecto'});
      }
      const rows=await r.json(); savedRow=rows?.[0]||{data:nuevoProject,updated_at:saveAt};
    }
  }catch(e){
    console.error('[save-project] Excepción al guardar:',e.message);
    return res.status(502).json({ok:false,error:'No se pudo guardar el proyecto'});
  }

  const projectGuardado={...(savedRow?.data||nuevoProject),__serverUpdatedAt:savedRow?.updated_at||saveAt};
  const {writeResponse}=await import('../src/lib/write_response.js');
  return res.status(200).json({ok:true,project:writeResponse('project',projectGuardado,appUser),updated_at:projectGuardado.__serverUpdatedAt});
}

// Fase 2E3D (sin cambios de lógica, fusionado aquí en Fase 3F-1) —
// endpoint de ESCRITURA server-side para `vehicles`, con merge contra la
// base real.
async function handleSaveVehicle(res, appUser, serviceKey, incomingVehicle) {
  if (!incomingVehicle || typeof incomingVehicle !== 'object' || Array.isArray(incomingVehicle)) {
    return res.status(400).json({ ok:false, error:'Falta el objeto de vehículo a guardar' });
  }
  if (!incomingVehicle.id) return res.status(400).json({ ok:false, error:'Falta id del vehículo' });

  let sanitizeVehicleUpdateForRole;
  try {
    const mod = await import('../src/lib/data_sanitize.js');
    sanitizeVehicleUpdateForRole = mod.sanitizeVehicleUpdateForRole;
    if (typeof sanitizeVehicleUpdateForRole !== 'function') throw new Error('Export esperado no encontrado');
  } catch(e) {
    console.error('[save-vehicle] No se pudo cargar data_sanitize.js:', e.message);
    return res.status(500).json({ ok:false, error:'No se pudo procesar la sanitización de datos' });
  }

  const restHeaders = { apikey:serviceKey, Authorization:`Bearer ${serviceKey}`, 'X-LP-Audit-Actor':appUser.id };

  // ── Leer el vehículo ACTUAL de la base ANTES de escribir ──
  let originalVehicle = null;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/vehicles?id=eq.${encodeURIComponent(incomingVehicle.id)}&user_id=eq.${WORKSPACE_ID}&select=data`, { headers:restHeaders });
    if (!r.ok) return res.status(502).json({ ok:false, error:'No se pudo leer el vehículo actual' });
    const rows = await r.json();
    originalVehicle = (rows && rows[0] && rows[0].data) || null;
  } catch(e) {
    console.error('[save-vehicle] Error leyendo vehículo actual:', e.message);
    return res.status(502).json({ ok:false, error:'No se pudo leer el vehículo actual' });
  }

  const originalArchived=originalVehicle?.archived===true;
  const requestedArchived=incomingVehicle.archived===true;
  const archiveChanged=originalVehicle ? originalArchived!==requestedArchived : requestedArchived;
  if(archiveChanged&&appUser.role!=='admin'){
    return res.status(403).json({ok:false,error:'Solo un admin puede archivar o restaurar vehículos'});
  }

  const nuevoVehicle = sanitizeVehicleUpdateForRole(originalVehicle, incomingVehicle, appUser);
  if(archiveChanged){
    if(requestedArchived){
      nuevoVehicle.archived=true;
      nuevoVehicle.archivedAt=new Date().toISOString();
      nuevoVehicle.archivedBy=appUser.email||appUser.name||'admin';
      if(!String(nuevoVehicle.archivedReason||'').trim()) delete nuevoVehicle.archivedReason;
    }else{
      delete nuevoVehicle.archived;
      delete nuevoVehicle.archivedAt;
      delete nuevoVehicle.archivedBy;
      delete nuevoVehicle.archivedReason;
    }
  }

  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/vehicles?on_conflict=id`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type':'application/json', Prefer:'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: incomingVehicle.id, user_id: WORKSPACE_ID,
        project_id: nuevoVehicle.projectId || null, // misma columna real que usa saveVehicle() en el cliente
        data: nuevoVehicle, updated_at: new Date().toISOString(),
      }),
    });
    if (!r.ok) {
      const detalle = await r.text().catch(()=> '');
      console.error('[save-vehicle] Error HTTP al guardar:', r.status, detalle);
      return res.status(502).json({ ok:false, error:'No se pudo guardar el vehículo' });
    }
  } catch(e) {
    console.error('[save-vehicle] Excepción al guardar:', e.message);
    return res.status(502).json({ ok:false, error:'No se pudo guardar el vehículo' });
  }

  let vehicleGuardado = nuevoVehicle;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/vehicles?id=eq.${encodeURIComponent(incomingVehicle.id)}&user_id=eq.${WORKSPACE_ID}&select=data`, { headers:restHeaders });
    if (r.ok) {
      const rows = await r.json();
      if (rows && rows[0] && rows[0].data) vehicleGuardado = rows[0].data;
    }
  } catch(e) { console.warn('[save-vehicle] No se pudo releer tras guardar, se regresa el valor calculado:', e.message); }

  const {writeResponse}=await import('../src/lib/write_response.js');
  return res.status(200).json({ok:true,vehicle:writeResponse('vehicle',vehicleGuardado,appUser) });
}
