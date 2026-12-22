const SUPA_URL = 'https://lzogvusabogzitwnlttb.supabase.co';
const SUPA_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx6b2d2dXNhYm9neml0d25sdHRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyNjY0NDEsImV4cCI6MjA5NTg0MjQ0MX0.IbX6NCBOOMdl9CAjn82GlOlIpRgolLZf_kLso35UK58';
// Mismo valor que src/lib/supabase.js:WORKSPACE_ID — duplicado a propósito,
// siguiendo la misma convención ya usada en api/admin-users.js y
// api/ai-proxy.js (cada endpoint serverless declara sus propias constantes,
// no importa src/lib/supabase.js).
const WORKSPACE_ID = '31daca2f-17ff-4ce1-83ca-99e2b31094b7';

// Fase 2E1 — endpoint de SOLO LECTURA, en paralelo a dbLoad() (que sigue
// intacto). Devuelve projects/vehicles/companies/config/auditLog del
// workspace, sanitizados según el rol real del usuario (nunca el que el
// cliente diga tener). Reutiliza sanitizeProjectForRole/sanitizeVehicleForRole
// de src/lib/data_sanitize.js vía import() dinámico -- ESM, no se reescribe
// su lógica. Mismo patrón de auth que api/admin-users.js: token real de
// Supabase Auth -> perfil en user_profiles -> solo entonces se consulta con
// SUPABASE_SERVICE_ROLE_KEY (nunca expuesta al cliente).
module.exports = async function handler(req, res) {
  if (process.env.VERCEL_ENV !== 'production') {
    return res.status(503).json({ ok:false, error:'Deshabilitado fuera de producción' });
  }
  if (req.method !== 'GET') return res.status(405).json({ ok:false, error:'Método no permitido' });

  // ── Sesión real ──
  const token = (req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ ok:false, error:'Falta sesión' });

  let authUser;
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/user`, { headers:{ apikey:SUPA_ANON_KEY, Authorization:`Bearer ${token}` } });
    if (!r.ok) return res.status(401).json({ ok:false, error:'Sesión inválida o expirada' });
    authUser = await r.json();
  } catch(e) { return res.status(401).json({ ok:false, error:'No se pudo verificar la sesión' }); }

  // ── Perfil activo -- el rol SIEMPRE sale de aquí, nunca del cliente ──
  let profile;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/user_profiles?id=eq.${authUser.id}&select=email,role,active,economics_read,economics_write`,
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

  if(String(req.query?.identity_only||'')==='1'){
    const {ocSignerCapabilityV2}=await import('../src/lib/oc_v2.js');
    return res.status(200).json({ok:true,approverExclusive:profile.role==='admin'&&!!process.env.LP_APPROVER_USER_ID&&authUser.id===process.env.LP_APPROVER_USER_ID,ocSigner:profile.role==='admin'&&ocSignerCapabilityV2(authUser.id,process.env.LP_OC_SIGNER_IDS)});
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return res.status(500).json({ ok:false, error:'No se puede procesar la solicitud' });

  const permissions = {};
  if (profile.economics_read !== null && profile.economics_read !== undefined) permissions.economics_read = profile.economics_read === true;
  if (profile.economics_write !== null && profile.economics_write !== undefined) permissions.economics_write = profile.economics_write === true;
  const appUser = { role: profile.role, permissions };
  const isAdmin = profile.role === 'admin';

  // ── Reutilizar la sanitización YA VALIDADA de src/lib/data_sanitize.js ──
  // import() dinámico porque este archivo es CommonJS (sin "type":"module"
  // en package.json, que no se toca) y data_sanitize.js/permissions.js son
  // ESM. Probado: Node 22.x resuelve esto sin error (con una advertencia de
  // rendimiento por reparseo, no un fallo) -- ver reporte de diagnóstico.
  let sanitizeProjectForRole, sanitizeVehicleForRole, removeSensitiveKeysDeep, sanitizeCompaniesForRole, sanitizeConfigForRole, visibleAuditEntries;
  try {
    const mod = await import('../src/lib/data_sanitize.js');
    ({visibleAuditEntries}=await import('../src/lib/audit_v2.js'));
    sanitizeProjectForRole = mod.sanitizeProjectForRole;
    sanitizeVehicleForRole = mod.sanitizeVehicleForRole;
    removeSensitiveKeysDeep = mod.removeSensitiveKeysDeep;
    sanitizeCompaniesForRole = mod.sanitizeCompaniesForRole;
    sanitizeConfigForRole = mod.sanitizeConfigForRole;
    if (typeof sanitizeProjectForRole !== 'function' || typeof sanitizeVehicleForRole !== 'function' || typeof removeSensitiveKeysDeep !== 'function'
        || typeof sanitizeCompaniesForRole !== 'function' || typeof sanitizeConfigForRole !== 'function') {
      throw new Error('Exports esperados no encontrados en data_sanitize.js');
    }
  } catch(e) {
    console.error('[get-workspace-data] No se pudo cargar data_sanitize.js:', e.message);
    return res.status(500).json({ ok:false, error:'No se pudo procesar la sanitización de datos' });
  }

  // ── Consultas -- mismo criterio que dbLoad() en src/lib/supabase.js ──
  const restHeaders = { apikey:serviceKey, Authorization:`Bearer ${serviceKey}` };
  async function fetchTable(table, extraQuery = '', select = 'data') {
    try {
      const r = await fetch(`${SUPA_URL}/rest/v1/${table}?user_id=eq.${WORKSPACE_ID}&select=${encodeURIComponent(select)}${extraQuery}`, { headers:restHeaders });
      if (!r.ok) { console.error(`[get-workspace-data] ${table} error HTTP ${r.status}`); return []; }
      return await r.json();
    } catch(e) { console.error(`[get-workspace-data] ${table} excepción:`, e.message); return []; }
  }
  // Mismo endpoint; paginación de la bitácora, sin añadir una función Vercel.
  if(String(req.query?.audit_only||'')==='1'){
    if(!isAdmin)return res.status(403).json({ok:false,error:'Bitácora reservada'});
    const offset=Number(req.query?.offset||0);
    if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return res.status(400).json({ok:false,error:'Página inválida'});
    try {
      const r=await fetch(`${SUPA_URL}/rest/v1/audit_log?user_id=eq.${WORKSPACE_ID}&select=data&order=created_at.desc,id.desc&limit=100&offset=${offset}`,{headers:restHeaders});
      if(!r.ok)return res.status(502).json({ok:false,error:'No se pudo leer la bitácora'});
      const raw=await r.json();
      return res.status(200).json({ok:true,items:visibleAuditEntries(raw,{...appUser,active:profile.active}),hasMore:raw.length===100});
    }catch(e){return res.status(502).json({ok:false,error:'No se pudo leer la bitácora'});}
  }
  function dedupById(arr) {
    const seen = new Set();
    return arr.filter(x => { if (!x || seen.has(x.id)) return false; seen.add(x.id); return true; });
  }

  let projectsRaw, vehiclesRaw, companiesRaw, configRaw, auditRaw;
  try {
    [projectsRaw, vehiclesRaw, companiesRaw, configRaw, auditRaw] = await Promise.all([
      fetchTable('projects','','data,updated_at'),
      fetchTable('vehicles'),
      fetchTable('companies'),
      fetchTable('config', '&limit=1'),
      // audit_log: solo se pide si el rol es admin -- ver decisión documentada
      // más abajo; evita traer del todo lo que no se va a poder devolver.
      isAdmin ? fetchTable('audit_log', '&order=created_at.desc&limit=200') : Promise.resolve([]),
    ]);
  } catch(e) {
    console.error('[get-workspace-data] Error consultando tablas:', e.message);
    return res.status(502).json({ ok:false, error:'No se pudo consultar el workspace' });
  }

  const projects  = dedupById(projectsRaw.map(r => ({...(r.data||{}),__serverUpdatedAt:r.updated_at||null})));
  const vehicles  = dedupById(vehiclesRaw.map(r => r.data));
  const companies = dedupById(companiesRaw.map(r => r.data));
  const config    = (configRaw && configRaw[0] && configRaw[0].data) || null;
  if(config?.notif){config.notif={...config.notif};delete config.notif.resendKey;}
  const auditLog  = visibleAuditEntries(auditRaw,{...appUser,active:profile.active});

  // ── Decisión: companies y config -- microfix (mensaje siguiente a Commit 3) ──
  // HALLAZGO real de escaneo (no supuesto): companies[].objetoSocial,
  // companies[].documentosMembretados[].cuerpo, y config.ocSettings.condicionesDefault
  // mencionaban "factura"/"fianza" en texto libre o en términos comerciales
  // por defecto. Se cierran con sanitizeCompaniesForRole/sanitizeConfigForRole
  // (nuevas en data_sanitize.js) -- admin sin cambios, empleado sin esos campos.
  // config NO se vacía por completo ({}): customProducts/checklistTemplate/
  // customStatuses siguen siendo necesarios para Catálogo/Bases, accesibles
  // para ambos roles -- solo se quita ocSettings, el campo con el hallazgo real.
  //
  // Decisión: audit_log SOLO para admin, [] para empleado.
  // Motivo (hallazgo de este diagnóstico, no una regla ya existente):
  // `details` de cada entrada es texto libre (ver src/App.js `log()`); se
  // confirmaron casos como "actualizó factura facturaAgencia" + folio
  // (src/views/Vehicles.js:392) y notas de proyecto truncadas a 60
  // caracteres (src/views/Projects.js:484) que podrían llegar a mencionar
  // datos sensibles según lo que escriba quien las genera. La vista 'audit'
  // ya es admin-only en permissions.js (VISTAS_EMPLEADO no la incluye) --
  // este endpoint solo cierra la misma puerta también en la respuesta de
  // red, en vez de dejarla abierta y ocultarla nada más en la UI.

  // inbox_items (incluido DF-001) NO forma parte de get-workspace-data.
  // Se carga por /api/inbox-list; por tanto un empleado nunca recibe DF-001 desde este endpoint.
  const {projectEconomicsResponseV2}=await import('../src/lib/economics_access_v2.js');
  const data = isAdmin
    ? { projects:projects.map(p=>projectEconomicsResponseV2(p,appUser)), vehicles, companies, config, auditLog }
    : {
        // Fase 2E1 — Commit 2: el hallazgo de `ordenesCompra` (precioUnit
        // sin sanear, equivalente a costoMSMS) ya se cerró en la fuente
        // compartida (sanitizeProjectForRole, src/lib/data_sanitize.js),
        // no solo aquí. removeSensitiveKeysDeep se mantiene como defensa de
        // SEGUNDA capa (para campos futuros que la sanitización explícita
        // no contemple todavía), no como el único lugar que lo resuelve.
        // Fase 2F1A: removeSensitiveKeysDeep ahora recibe appUser -- ya no
        // borra por igual a cualquier no-admin; 'empleado' (operativo)
        // conserva costo/factura/precio, solo pierde lo estratégico.
        projects: projects.map(p => {
          const version=p.__serverUpdatedAt||null;
          const clean={...p}; delete clean.__serverUpdatedAt;
          return {...projectEconomicsResponseV2(removeSensitiveKeysDeep(sanitizeProjectForRole(clean, appUser), appUser),appUser),__serverUpdatedAt:version};
        }),
        vehicles: vehicles.map(v => removeSensitiveKeysDeep(sanitizeVehicleForRole(v, appUser), appUser)),
        companies: sanitizeCompaniesForRole(companies, appUser),
        config: sanitizeConfigForRole(config, appUser),
        auditLog: [],
      };

  return res.status(200).json({
    ok: true,
    user: { id: authUser.id, email: profile.email, role: profile.role },
    data,
  });
};
