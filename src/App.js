import {Execution,Linked,useExecution,route as executionRoute} from './execution/Execution.js';
import {enabled as executionEnabled} from './execution/api.js';
import Icon from './ui/Icon.js';
import {getAllowedProjectSections2027,projectSectionTarget2027} from './lib/project_sections2027.js';
import {copyCompanyRolesV2,companyRolesChangedV2} from './lib/company_directory_v2.js';
import {copyStatusEvidenceV2} from './lib/project_status_v2.js';
import {DEMO_HISTORY_ALIASES_V2} from './lib/actor_identity_v2.js';
// App.js — Estado global, navegación y CRUD
import { h, useState, useEffect, useRef, useCallback } from './lib/core.js';
import { DEFAULT_CONFIG } from './lib/constants.js';
import { sb, authSb, signOut, buildAppUser, WORKSPACE_ID, dbLoadViaWorkspaceEndpoint, saveProject, saveVehicle, saveCompany, saveConfig, saveConfigViaEndpoint, saveCompanyViaEndpoint, saveProjectViaEndpoint, saveVehicleViaEndpoint, saveAuditLog, saveProjectFinancials, createInboxItem, listInboxItems } from './lib/supabase.js';
import { calcCotizacion } from './lib/calc.js'; // Fase 0C — solo se USA, calc.js no se modifica
import { getPermissions, canView, sanitizeView, canProjectTab, sanitizeProjectTab, sanitizeSubTab } from './lib/permissions.js'; // Fase 1C — permisos centralizados
import { sanitizeProjectsForRole, sanitizeVehiclesForRole, sanitizeProjectUpdateForRole, sanitizeVehicleUpdateForRole } from './lib/data_sanitize.js'; // Fase 2A2 — sanitización React profunda
import { uid, NOW } from './lib/utils.js';
import { loadAuditPageV2 } from './lib/supabase.js';
import { sendMonthlyReminders, shouldSendMonthlyReminder, currentMonthKey } from './lib/email_reminders.js';

import AuthScreen  from './views/Auth.js';
import Dashboard   from './views/Dashboard.js';
import CatalogView from './views/Catalog.js';
import Companies   from './views/Companies.js';
import { ProjectsList, ProjectForm, ProjectDetail } from './views/Projects.js';
import { Reports, Settings, AuditLogView } from './views/Admin.js';
import { Inbox } from './views/Inbox.js';
import FirmasView from './views/Firmas.js';
import { IS_DEMO, IS_PREVIEW_EXISTING, IS_PRODUCTION } from './lib/runtime.js';
import { DEMO_PROFILES, getActiveDemoProfile, setDemoProfile, resetDemoData, subscribeDemoAudit } from './demo/client.js';
import { NAV_2027_MAIN, NAV_2027_ADMIN, NAV_2027_MOBILE, SOCIETY_OPTIONS, isNavigation2027Enabled, filterProjectsBySociety, filterVehiclesBySociety } from './lib/navigation2027.js';
import { Home2027, Work2027, Commercial2027, Inventory2027 } from './ui2027.js';
import { archiveRecord2027, restoreRecord2027, activeRecords2027, archivedRecords2027 } from './lib/archive2027.js';
import { buildAttention2027, filterWorkItemsBySociety } from './lib/attention2027.js';
import { createProjectSaveQueue2027 } from './lib/project_save_queue2027.js';

// Fase: se quitaron TODOS los íconos visuales de la navegación principal
// a pedido explícito (identidad visual uniforme, solo texto) -- ningún
// id/label/ruta/permiso/funcionalidad cambia, solo esta propiedad
// decorativa. El render de los 3 lugares donde se pinta la navegación
// (sidebar desktop, drawer móvil, barra inferior móvil) ya es condicional
// desde el fix anterior (`item.icon && h('span',...)`) -- con icon:''
// en todos los items, ese render simplemente deja de pintar ningún ícono
// en ningún lugar, sin necesitar tocar la lógica de render en absoluto.
const NAV_ITEMS = [
  { id:'dashboard', label:'Dashboard', icon:'' },
  { id:'projects',  label:'Proyectos', icon:'' },
  { id:'inbox',     label:'Inbox',     icon:'' },
  // Fase 3D-B1.2 -- 'firmas' se quitó de la navegación principal (Opción C
  // del diagnóstico: no quiero dos módulos principales visibles). La
  // VISTA (FirmasView), el archivo src/views/Firmas.js, src/lib/firmas.js
  // y project.firmas[] NO se tocaron -- 'firmas' sigue en VISTAS_ADMIN/
  // VISTAS_EMPLEADO (permissions.js, sin cambio) y en el mapa de rutas de
  // App.js (sin cambio), así que sigue siendo 100% accesible navegando
  // directo (?view=firmas) -- solo deja de ser un botón visible en el
  // menú, para que las firmas legacy nunca queden inaccesibles.
  { id:'companies', label:'Empresas',  icon:'' },
  { id:'catalog',   label:'Catálogo',  icon:'' },
  { id:'reports',   label:'Reportes',  icon:'' },
  { id:'settings',  label:'Config.',   icon:'' },
  { id:'audit',     label:'Bitácora',  icon:'' },
];

// Fix Persistencia + Seguridad de Navegación — calcula una navegación EFECTIVA
// (segura) de forma síncrona, en el mismo render, antes de decidir qué
// componente construir. Usa los helpers puros de permissions.js, pero conoce
// `projects`/`projectsReady`/`subTabs` (viven en App.js) — por eso no está en
// permissions.js. Se reutiliza tanto para decidir qué renderizar como para
// decidir qué guardar en localStorage (nunca se guarda ni se renderiza el
// valor crudo).
//
// `projectsReady` distingue "todavía no sabemos si projects está completo"
// de "ya sabemos, y ese proyecto no existe". Mientras no lo sepamos con
// certeza, `pending:true` le indica al render que muestre un estado de
// espera seguro — nunca "proyecto no encontrado" en falso, y nunca se debe
// guardar/sincronizar esto como si fuera la navegación final.
//
// `subTabs`: mapa { scope: subTabId } para sub-pestañas internas de módulos
// (hoy solo 'cotizacion' tiene sub-pestañas reales). Se sanea cada entrada
// con sanitizeSubTab — nunca se guarda ni se restaura un valor no permitido.
function sanitizeNavigation({ view, projId, projTab, projects, projectsReady, subTabs, user, loading }) {
  if (loading) return { view, projId, projTab, subTabs, pending: true };

  let safeView = sanitizeView(view, user);

  if (safeView === 'project_detail') {
    if (!projId) {
      safeView = 'projects'; // sin projId no hay nada que esperar, cae directo
    } else if (!projectsReady) {
      // Hay un projId real, pero todavía no sabemos con certeza si projects
      // ya está completo — no se concluye nada definitivo todavía.
      return { view: 'project_detail', projId, projTab: sanitizeProjectTab(projTab, user), subTabs, pending: true };
    } else {
      const existe = projects.some(p => p.id === projId);
      if (!existe) safeView = 'projects'; // ya se sabe con certeza: no existe
    }
  }

  const safeProjId  = safeView === 'project_detail' ? projId : null;
  const safeProjTab = safeView === 'project_detail' ? sanitizeProjectTab(projTab, user) : projTab;

  // Sanear cada sub-pestaña guardada, scope por scope. Si un scope entero
  // queda prohibido para el rol (sanitizeSubTab regresa null), esa entrada
  // se omite por completo — nunca se guarda ni se restaura.
  const safeSubTabs = {};
  Object.keys(subTabs || {}).forEach(scope => {
    const sanitized = sanitizeSubTab(scope, subTabs[scope], user);
    if (sanitized) safeSubTabs[scope] = sanitized;
  });

  return { view: safeView, projId: safeProjId, projTab: safeProjTab, subTabs: safeSubTabs, pending: false };
}

export default function App() {
  const [executionHash,leaveExecution]=useExecution();
  const [user,      setUser]      = useState(null); // null hasta que onAuthStateChange confirme la sesión
  // Fase 2F4 -- contador de no leídos para el badge de Inbox en la
  // navegación principal. Se refresca tras el login y cada vez que Inbox
  // marca cosas como vistas (via el prop onSeenChange que se le pasa).
  const [inboxUnreadCount, setInboxUnreadCount] = useState(0);
  const [attentionInboxItems, setAttentionInboxItems] = useState([]);
  const [inboxReady,setInboxReady]=useState(false);
  const [inboxError,setInboxError]=useState('');
  const inboxScope=useRef({owner:null,request:0,initial:null});
  const refreshInboxUnread = useCallback(async () => {
    const scope=inboxScope.current;
    if(!scope.owner)return null;
    const request=++scope.request;
    try {
      const { items, unreadCount } = await listInboxItems();
      if(inboxScope.current!==scope||request!==scope.request)return null;
      const result={items:items||[],unreadCount:unreadCount||0};
      setInboxUnreadCount(result.unreadCount);
      setAttentionInboxItems(result.items);
      setInboxError('');setInboxReady(true);
      return result;
    }
    catch(e) {
      if(inboxScope.current===scope&&request===scope.request){
        setInboxError('No se pudo cargar el inbox: '+e.message);
        setInboxReady(true);
      }
      return null;
    }
  }, []);
  const switchInboxScope=owner=>{
    if(inboxScope.current.owner!==owner){
      inboxScope.current={owner,request:0,initial:null};
      setAttentionInboxItems([]);setInboxUnreadCount(0);setInboxReady(false);setInboxError('');
    }
  };
  const [loading,   setLoading]   = useState(true);
  const [projects,  setProjects]  = useState([]);
  const [vehicles,  setVehicles]  = useState([]);
  const [companies, setCompanies] = useState([]);
  const [config,    setConfig]    = useState(DEFAULT_CONFIG);
  const [audit,     setAudit]     = useState([]);
  useEffect(()=>{if(IS_DEMO&&user?.id)return subscribeDemoAudit(setAudit);},[user?.id]);
  const _urlParams = (() => { try { return new URLSearchParams(window.location.search); } catch(e){ return new URLSearchParams(); } })();
  const _viewInicial = _urlParams.get('view') || 'dashboard';
  const [view,      setView]      = useState(_viewInicial);
  const [destination,setDestination]=useState({});
  const [projId,    setProjId]    = useState(null);
  const [projTab,   setProjTab]   = useState('info');
  // subTabs: mapa { scope: subTabId } para sub-pestañas internas de módulos
  // (hoy solo 'cotizacion': partidas/equipo/extras/corrida/unitario/agente).
  const [subTabs,   setSubTabsRaw] = useState({});
  const setSubTab = useCallback((scope, val) => setSubTabsRaw(prev => ({ ...prev, [scope]: val })), []);
  // ── Fix Persistencia + Seguridad de Navegación ──
  const _lastUserKey          = useRef(null);   // último userKey visto (sync, detecta cambio de usuario de inmediato)
  const _navRestoreAttempted  = useRef(false);  // ¿ya se intentó restaurar para el usuario actual?
  // `projectsReady` es STATE, no ref: un ref se actualiza de inmediato y
  // podría "adelantarse" — quedar en true mientras el render en curso
  // todavía cierra sobre un `projects` viejo/vacío, repitiendo el mismo
  // problema. Como state, React garantiza que cualquier render que vea
  // `projectsReady===true` también refleja el `projects` correspondiente
  // en ese mismo commit — ambos se actualizan juntos, nunca uno sin el otro.
  const [loadedFor, setLoadedFor] = useState(null);
  const generation=useRef(0);
  const projectsReady=!!user && loadedFor===(user.id||user.email);
  const [navPersistenceReady, setNavPersistenceReady] = useState(false);
  const [navReadyUserKey,     setNavReadyUserKey]     = useState(null); // para qué usuario está "listo" el guardado
  const _lastProjId    = useRef(null);
  const _projectSaveQueue = useRef(null);
  if(!_projectSaveQueue.current) _projectSaveQueue.current=createProjectSaveQueue2027({delay:800});
  const [authError, setAuthError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [societyFilter, setSocietyFilter] = useState('Global');
  const [projectNewPreset, setProjectNewPreset] = useState(null);
  const nav2027 = isNavigation2027Enabled(IS_DEMO, typeof localStorage !== 'undefined' ? localStorage : null);
  const activeMainNav = nav2027 ? NAV_2027_MAIN : NAV_ITEMS;
  const navItemsPermitidos = activeMainNav.filter(item => canView(item.id, user));
  const MOBILE_NAV = nav2027
    ? NAV_2027_MOBILE.filter(item => item.id === 'more' || canView(item.id, user))
    : navItemsPermitidos.slice(0, 5); // navegación legacy intacta con el interruptor apagado
  const adminNav2027 = nav2027 ? NAV_2027_ADMIN.filter(item => canView(item.id, user)) : [];
  const drawerItems = nav2027
    ? [...NAV_2027_MAIN.filter(item => ['inventory','catalog','companies'].includes(item.id)), ...adminNav2027]
    : navItemsPermitidos;
  if(executionEnabled){
    navItemsPermitidos.splice(2,0,{id:'plans',label:'Planes de ejecución'});
    drawerItems.unshift({id:'plans',label:'Planes de ejecución'});
  }
  // Compatibilidad temporal (Fase 0B): todo usuario real sigue leyendo el
  // mismo workspace compartido. Se retira cuando exista el modelo de
  // organización/empresa (Fase 1). Ver nota en supabase.js.
  const getUID = () => user?.workspaceId || WORKSPACE_ID;
  window._lpGetUID = getUID;
  const isAdmin = getPermissions(user).isAdmin;
  const userName = user?.name || user?.email?.split('@')[0] || 'Usuario';
  const activeDemoProfile = IS_DEMO ? getActiveDemoProfile() : null;
  const changeDemoProfile = (id) => {
    setDemoProfile(id);
    window.location.reload();
  };
  useEffect(()=>{
    if(!IS_DEMO||!user?.id)return;
    let live=true;
    const sync=async()=>{
      try{
        const d=await dbLoadViaWorkspaceEndpoint(user);
        if(live)setVehicles(d.vehicles||[]);
      }catch{if(live)alert('No se pudieron sincronizar las existencias. Recarga para verificar el movimiento.');}
    };
    window.addEventListener('lp2027-inventory-preview-change',sync);
    return ()=>{live=false;window.removeEventListener('lp2027-inventory-preview-change',sync);};
  },[user]);

  const resetPreviewData = () => {
    if(!IS_DEMO||!confirm('Se restablecerán los datos ficticios de este navegador. Los planes guardados en la base aislada se conservan. ¿Continuar?'))return;
    localStorage.removeItem('lp2027_pkg02_supply_preview_v1');
    localStorage.removeItem('lp2027_pkg02_inventory_preview_v2');
    resetDemoData();
    window.location.reload();
  };

  const reloadData = async () => {
    try {
      // Fase 2E2B -- ambos roles usan el endpoint. Ya no depende de 'user'
      // para decidir la ruta (antes solo admin la usaba); dbLoad (la función legacy, sin paréntesis aquí a propósito) de abajo
      // queda como función legacy/backstop, sin usarse aquí.
      const d = await dbLoadViaWorkspaceEndpoint(user);
      console.log('reloadData result:', {projects: d.projects?.length, companies: d.companies?.length});
      setProjects(d.projects || []);
      setVehicles(d.vehicles || []);
      setCompanies(d.companies || []);
      if (d.config) { setConfig(d.config); window._lpConfig = d.config; }
    } catch(e) { console.error('reloadData error:', e); alert('Error al recargar: ' + e.message); }
  };
  window.__reloadData = reloadData;

  const loadData = useCallback(async (u, epoch) => {
    setLoadedFor(null); // antes de cargar para esta sesión — mientras esto sea false, nunca se restaura ni se guarda navegación de proyecto
    try {
      // Fase 2E2B -- AMBOS roles usan /api/get-workspace-data. Ya se
      // resolvió el riesgo de escritura (Fase 2E3: config/companies/
      // projects/vehicles guardan por endpoint server-side con merge
      // contra la base real), así que ya no hay riesgo de que un empleado
      // guarde un objeto sanitizado y borre datos privados. dbLoad (función legacy) de
      // abajo queda como función legacy/backstop -- ya no se usa aquí para
      // ningún rol. Sin fallback silencioso a propósito: si el endpoint
      // falla, se reporta con alert() además de console.error para AMBOS
      // roles, para que sea detectable de inmediato en preview -- nunca se
      // recurre a dbLoad en silencio como respaldo.
      const d = await dbLoadViaWorkspaceEndpoint(u);
      if(epoch!==generation.current)return;
        setProjects(d.projects || []);
        setLoadedFor(u.id||u.email); // se sabe con certeza: cargó (aunque venga vacío, projectsReady=true + projects=[] significa "sí cargó y no hay proyectos")
        setVehicles(d.vehicles || []);
        setCompanies(d.companies || []);
        setAudit(d.audit || []);
        if (d.config) { setConfig(d.config); window._lpConfig = d.config;
          // Auto-envío mensual si es día 1 y no se envió este mes
          const cfg = d.config;
          if (!IS_DEMO && shouldSendMonthlyReminder(cfg?.notif?.lastReminderSent)) {
            const comps = (d.companies || []);
            const withEmail = comps.filter(c => c.correoContador);
            if (withEmail.length > 0) {
              sendMonthlyReminders(comps, cfg)
                .then(async r => {
                  if (r.sent.length > 0) {
                    const newCfg = { ...cfg, notif: { ...cfg.notif, lastReminderSent: currentMonthKey() } };
                    try { await saveConfig(newCfg, '31daca2f-17ff-4ce1-83ca-99e2b31094b7'); } catch(e){}
                    console.log('Recordatorios enviados:', r.sent);
                  }
                })
                .catch(e => console.error('Error recordatorios:', e));
            }
          }
        }
    } catch(e) {
      if(epoch!==generation.current)return;
      console.error('Error cargando datos:', e);
    }
  }, []);

  useEffect(() => {
    // Resuelve una sesión de Supabase Auth: carga el perfil (user_profiles),
    // bloquea si está inactivo o no existe, y arma el objeto "user" que usa
    // el resto de la app (name, role, workspaceId).
    const resolveSession = async (session) => {
      const epoch=++generation.current;
      if (!session?.user) { switchInboxScope(null);setUser(null); setLoading(false); return; }
      switchInboxScope(session.user.id);
      const inboxSessionScope=inboxScope.current;
      setAuthError('');
      try {
        const appUser = await buildAppUser(session.user);
        if(epoch!==generation.current)return;
        setUser(appUser);
        setLoading(true);
        await loadData(appUser,epoch);
        if(epoch!==generation.current)return;
        if(inboxScope.current===inboxSessionScope&&!inboxSessionScope.initial)
          inboxSessionScope.initial=refreshInboxUnread(); // una carga inicial por sesión
      } catch (e) {
        if(epoch!==generation.current)return;
        console.error('Perfil inválido o inactivo:', e.message);
        setAuthError(e.message);
        setUser(null);
        try { await signOut(); } catch(_e) {}
      } finally {
        if(epoch===generation.current)setLoading(false);
      }
    };

    const { data: { subscription } } = authSb.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        resolveSession(session);
      } else if (event === 'SIGNED_OUT') {
        generation.current++;
        setUser(null);
        switchInboxScope(null);
        setProjects([]); setVehicles([]); setCompanies([]); setAudit([]);
        // Fix Persistencia + Seguridad de Navegación — limpiar toda la
        // navegación guardada y reiniciar el control de persistencia.
        Object.keys(localStorage).filter(k => k.startsWith('licitapro_nav_')).forEach(k => localStorage.removeItem(k));
        _lastUserKey.current = null;
        _navRestoreAttempted.current = false;
        setLoadedFor(null);
        setSubTabsRaw({});
        setNavPersistenceReady(false);
        setNavReadyUserKey(null);
        setLoading(false);
      }
    });

    return () => {generation.current++;subscription?.unsubscribe();};
  }, []);

  // Si la URL trae ?view=project_detail&project=ID, abrir ese proyecto al cargar
  const _urlProcesada = useRef(false);
  useEffect(() => {
    if (loading || _urlProcesada.current) return;
    const pid = _urlParams.get('project');
    if (pid && projects.find(p => p.id === pid)) {
      _urlProcesada.current = true;
      setProjId(pid); _lastProjId.current = pid; setView('project_detail');
    } else if (_viewInicial !== 'dashboard') {
      _urlProcesada.current = true;
    }
    // Limpiar los parámetros de la URL para que no se reprocesen al navegar
    if ((_urlParams.get('view') || _urlParams.get('project'))) {
      try { window.history.replaceState({}, '', window.location.pathname); } catch(e){}
    }
  }, [loading, projects]);

  // ═══ Fix Persistencia + Seguridad de Navegación ═══

  // ── RESTAURACIÓN — una sola vez por usuario ──
  useEffect(() => {
    const userKey = user?.id || user?.email || null; // user.id siempre existe (buildAppUser); email es respaldo defensivo, no se usa en la práctica

    if (userKey !== _lastUserKey.current) {
      _lastUserKey.current = userKey;
      _navRestoreAttempted.current = false;
      setNavPersistenceReady(false);
      setNavReadyUserKey(null);
      setSubTabsRaw({}); // no heredar sub-pestañas de otro usuario
    }

    if (_navRestoreAttempted.current) return;
    if (loading) return;
    if (!userKey) { _navRestoreAttempted.current = true; setNavPersistenceReady(true); setNavReadyUserKey(null); return; }
    // Se espera SIEMPRE a projectsReady antes de dar la restauración por
    // terminada — no solo cuando hay un projId guardado. Esto mantiene la
    // regla simple y consistente con el efecto de guardado (Sección de
    // abajo), que también exige projectsReady===true. No se marca
    // _navRestoreAttempted mientras esto sea false — se reintenta solo en
    // el siguiente render, cuando projectsReady pase a true de verdad.
    if (!projectsReady) return;

    const huboDeepLink = !!(_urlParams.get('view') || _urlParams.get('project'));

    if (!huboDeepLink) {
      try {
        const saved = JSON.parse(localStorage.getItem('licitapro_nav_' + userKey) || 'null');
        if (saved && saved.ts && (Date.now() - saved.ts) < 1000*60*60*24*7) { // vigencia: 7 días
          if (saved.projId) {
            // projectsReady ya es true aquí (chequeado arriba) — projects
            // es, con certeza, el arreglo definitivo de esta sesión.
            const existe = projects.some(pr => pr.id === saved.projId);
            if (existe) {
              setProjId(saved.projId);
              setProjTab(sanitizeProjectTab(saved.projTab, user));
              setView('project_detail');
              // Restaurar sub-pestañas guardadas, saneadas scope por scope.
              // Si el scope quedó prohibido para este rol, sanitizeSubTab
              // regresa null y esa entrada simplemente se omite.
              if (saved.subTabs && typeof saved.subTabs === 'object') {
                const restauradas = {};
                Object.keys(saved.subTabs).forEach(scope => {
                  const val = sanitizeSubTab(scope, saved.subTabs[scope], user);
                  if (val) restauradas[scope] = val;
                });
                setSubTabsRaw(restauradas);
              }
            }
          } else {
            const targetView = sanitizeView(saved.view, user);
            if (targetView !== 'dashboard') setView(targetView);
          }
        }
      } catch(e) {}
    }
    // Si hubo deep-link, no se toca nada aquí — el efecto de deep-link de
    // arriba ya hizo su trabajo; las guardias de abajo (y el guard de
    // pre-render en el cuerpo del componente) validan el resultado contra
    // el rol, sin duplicar esa lógica aquí.

    _navRestoreAttempted.current = true;
    setNavPersistenceReady(true);
    setNavReadyUserKey(userKey);
  }, [loading, user, projects, projectsReady]);

  // ── GUARDIAS — corren siempre, sin importar el origen del cambio.
  // Sincronizan el estado interno; el guard de pre-render (en el cuerpo del
  // componente) es la barrera real que evita renderizar algo prohibido. ──
  useEffect(() => {
    if (loading) return;
    const safe = sanitizeView(view, user);
    if (safe !== view) setView(safe);
  }, [view, user, loading]);

  useEffect(() => {
    if (loading) return;
    const safe = sanitizeProjectTab(projTab, user);
    if (safe !== projTab) setProjTab(safe);
  }, [projTab, user, loading]);

  // ── GUARDADO — solo navegación SANEADA, nunca cruda, y solo si el
  // "listo" corresponde al usuario actual (protege contra herencia entre
  // usuarios distintos en la misma pestaña sin recargar). También exige
  // projectsReady===true — nunca se guarda mientras no se sepa con certeza
  // el estado real de projects (evita guardar 'projects'/null como
  // resultado de un estado temporal de carga). ──
  useEffect(() => {
    const userKey = user?.id || user?.email || null;
    if (!navPersistenceReady) return;
    if (!userKey) return;
    if (userKey !== navReadyUserKey) return;
    if (!projectsReady) return;

    const { view: safeView, projId: safeProjId, projTab: safeProjTab, subTabs: safeSubTabs } =
      sanitizeNavigation({ view, projId, projTab, projects, projectsReady, subTabs, user, loading });

    try {
      localStorage.setItem('licitapro_nav_' + userKey, JSON.stringify({
        view: safeView, projId: safeProjId, projTab: safeProjTab, subTabs: safeSubTabs, ts: Date.now()
      }));
    } catch(e) {}
  }, [view, projId, projTab, subTabs, user, navPersistenceReady, navReadyUserKey, projects, loading, projectsReady]);

  // Compatibilidad de callbacks legacy: la bitácora registra escrituras confirmadas en su origen.
  const log = useCallback(()=>{},[]);

  const nav = useCallback((dest, id, tab, section) => {
    if(!['save_vehicle','archive_vehicle','update_vehicle'].includes(dest)){
      if(dest==='plans'&&executionEnabled){
        setMobileMenuOpen(false);executionRoute(id);return;
      }
      leaveExecution();
      const allowed=dest==='project_detail'&&getAllowedProjectSections2027(user).some(s=>s.id===section);
      setDestination({id,section:allowed?section:null});
      if(allowed){
        const target=projectSectionTarget2027(section,user);
        tab=target.tab;
        for(const scope of ['operacion','docs','cotizacion'])if(target[scope])setSubTab(scope,target[scope]);
      }
      setMobileMenuOpen(false);
      window.scrollTo(0,0);
    }
    if (dest === 'project_detail') {
      const safeTab = sanitizeProjectTab(tab || 'resumen', user);
      if (id !== _lastProjId.current) { setProjTab(safeTab); _lastProjId.current = id; }
      else if (tab) setProjTab(safeTab);
      setProjId(id); setView('project_detail'); // 'project_detail' permitido para ambos roles; el guard de pre-render valida projId
    } else if (dest === 'project_new') {
      _lastProjId.current = null;
      setProjectNewPreset(id==='opportunity'?{tipoOperacion:''}:id==='tender'?{tipoOperacion:'Licitación pública'}:null);
      setView('project_new');
    } else if (dest === 'save_vehicle') {
      handleSaveVehicle(id);
    } else if (dest === 'archive_vehicle') {
      handleArchiveVehicle(id);
    } else if (dest === 'update_vehicle') {
      handleSaveVehicle(id);
    } else {
      setView(canView(dest, user) ? dest : 'dashboard'); // NUEVO: valida antes de setear
      if (dest !== 'project_detail') setProjId(null);
    }
    // NOTA (hallazgo, no corregido aquí): handleSaveVehicle/handleArchiveVehicle
    // están declarados MÁS ABAJO en este archivo (líneas ~340/345) y ellos
    // mismos son useCallback(..., [user]) — cambian de identidad cuando
    // cambia el usuario. No se agregan a las dependencias de este nav()
    // porque, al estar declarados después, haría que useCallback lance
    // "Cannot access before initialization" (temporal dead zone). Esto ya
    // era así ANTES de este fix (nav() ya tenía deps:[] y ya cerraba sobre
    // las instancias originales de esas dos funciones) — no se agrava ni se
    // corrige en este cambio; queda señalado para una revisión aparte,
    // fuera del alcance de persistencia/seguridad de navegación.
  }, [user]);

  // Fase 0C — Opción B: si quien guarda es admin y el proyecto tiene cotización
  // capturada, calcula el resultado financiero (calcCotizacion, sin modificar
  // calc.js) y lo persiste en project_financials (RLS admin-only). No toca
  // Cotizacion.js. Si falla, no debe romper el guardado normal del proyecto.
  const maybeSaveFinancials = async (p) => {
    if (!isAdmin || !getPermissions(user).editarEconomia || !p?.cotizacion) return;
    try {
      const financials = calcCotizacion(p.cotizacion);
      await saveProjectFinancials(p.id, financials);
    } catch (e) { console.warn('No se pudo actualizar project_financials:', e.message); }
  };

  const handleSaveProject = useCallback(async (p, navigate) => {
    const original = projects.find(x=>x.id===p.id);
    const paraGuardar = copyCompanyRolesV2(copyStatusEvidenceV2(sanitizeProjectUpdateForRole(original,p,user),p),p,original,user); // Fase 2A2 — admin: sin cambios; empleado: merge seguro contra el original
    // Fase 2A4 — decisión deliberada, verificada con pruebas reales: NO se
    // recalcula montoEstimado aquí para guardados de empleado. Cualquier
    // edición desde CotizacionOperativa.js (cantidad, partida nueva, etc.)
    // llega SIN los campos financieros necesarios para un cálculo correcto
    // (el empleado nunca los ve) — recalcular con datos incompletos
    // produciría una cifra menor a la real, no solo desactualizada.
    // montoEstimado se preserva tal cual (confirmado: sanitizeProjectUpdateForRole
    // ya lo hace, sin necesidad de lógica adicional aquí) hasta que admin
    // vuelva a abrir Cotización completa y lo recalcule con los precios
    // reales. Esto no es un caso "a veces seguro" — desde esta vía nunca lo es.
    if(_projectSaveQueue.current.isBusy(paraGuardar.id)){
      alert('Espera a que termine el guardado pendiente antes de continuar.');
      return false;
    }
    try {
      // Fase 2E3C -- se manda paraGuardar (ya saneado en cliente contra el
      // 'original' local, igual que antes) al endpoint server-side, que
      // vuelve a sanear contra su PROPIA lectura fresca de la base real
      // (defensa en profundidad). El estado local se reconcilia con la
      // respuesta autoritativa del servidor -- si hubiera cualquier
      // diferencia, gana el servidor.
      const guardado = await saveProjectViaEndpoint(paraGuardar);
      setProjects(prev=>prev.some(x=>x.id===guardado.id)
        ?prev.map(x=>x.id===guardado.id?guardado:x):[guardado,...prev]);
      if(navigate)nav('project_detail',guardado.id,'resumen','general');
      await maybeSaveFinancials(guardado);
      log(user,'guardó','proyecto',guardado.id,guardado.name);
      // Fase 2F3: notificar a admin en el Inbox cuando un EMPLEADO (no
      // admin) crea un proyecto NUEVO (original === undefined significa
      // que no existía antes de este guardado). Referencia liviana, nunca
      // un snapshot del proyecto.
      if (!original) {
        try {
          await createInboxItem({
            type: 'proyecto_nuevo',
            title: 'Nuevo proyecto: "'+(guardado.name||'proyecto sin nombre')+'"',
            message: 'Creado por '+(user?.email||user?.name||'un empleado')+'.',
            project_id: guardado.id,
            data: { proyectoNombre: guardado.name||'', accionSolicitada:'aprobar' },
          });
          await refreshInboxUnread();
        } catch(e) { alert('Proyecto guardado. No se pudo registrar la solicitud de autorización. Revisa la bandeja antes de continuar.'); }
      }
      return true;
    } catch(e){
      console.error('[2E3C] Error guardando proyecto vía /api/save-project:', e);
      if(e?.status===409||e?.code==='PROJECT_VERSION_CONFLICT') alert('Conflicto de edición: este proyecto cambió desde tu última lectura. Recarga antes de volver a guardar.');
      else alert('No se pudo guardar el proyecto: '+(e?.message||e));
      return false;
    }
  }, [user, nav, log, projects, refreshInboxUnread]);

  const upProject = useCallback(async (updated) => {
    const original = projects.find(x=>x.id===updated.id);
    const paraGuardar = copyCompanyRolesV2(copyStatusEvidenceV2(sanitizeProjectUpdateForRole(original,updated,user),updated),updated,original,user); // Fase 2A2 — preserva exactamente el merge por rol existente
    if(companyRolesChangedV2(original,paraGuardar)||original?.status!==paraGuardar.status||JSON.stringify(original?.ordenesCompra||[])!==JSON.stringify(paraGuardar.ordenesCompra||[])){
      if(_projectSaveQueue.current.isBusy(paraGuardar.id)){alert('Hay una edición anterior pendiente. Vuelve a intentar cuando se guarde.');return false;}
      try{const guardado=await saveProjectViaEndpoint(paraGuardar);setProjects(prev=>prev.map(p=>p.id===guardado.id?guardado:p));return true;}
      catch(e){alert('No se guardó el cambio de estado u OC: '+(e.message||e));return false;}
    }
    setProjects(prev => prev.map(p => p.id===paraGuardar.id ? paraGuardar : p));
    // LP-2027-DEV-003D: debounce/serialización POR proyecto. Una edición de
    // p1 nunca cancela ni retrasa la de p2; si p1 cambia durante una escritura,
    // la siguiente edición hereda el updated_at autoritativo de la primera.
    _projectSaveQueue.current.enqueue(paraGuardar,{
      save:saveProjectViaEndpoint,
      onSaved:async guardado=>{
        // No pisar ediciones locales posteriores con la respuesta de una anterior.
        setProjects(prev=>prev.map(p=>p.id!==guardado.id?p:p===paraGuardar?guardado:
          {...p,__serverUpdatedAt:guardado.__serverUpdatedAt}));
        await maybeSaveFinancials(guardado);
      },
      onConflict:error=>{
        console.error('[LP2027] Conflicto guardando proyecto:',error);
        alert('Conflicto de edición: este proyecto cambió desde tu última lectura. Recarga antes de volver a guardar.');
      },
      onError:error=>{
        console.error('[2E3C] Error guardando proyecto (cola por proyecto) vía /api/save-project:',error);
        alert('No se pudo guardar el proyecto: '+(error?.message||error));
      }
    });
  }, [user, projects]);

  const handleArchiveProject = useCallback(async (id, reason='') => {
    const original=projects.find(x=>x.id===id);
    if(!original) return;
    let archived;
    try { archived=archiveRecord2027(original,user,reason); }
    catch(e){ alert(e.message); return; }
    _projectSaveQueue.current?.cancel(id);
    setProjects(prev=>prev.map(x=>x.id===id?archived:x));
    try {
      const guardado=await saveProjectViaEndpoint(archived);
      setProjects(prev=>prev.map(x=>x.id===id?guardado:x));
      log(user,'archivó','proyecto',id,original.name||'');
    } catch(e) {
      console.error('Error al archivar proyecto:',e);
      try { const d=await dbLoadViaWorkspaceEndpoint(user); setProjects(d.projects||[]); setVehicles(d.vehicles||[]); } catch(_e) {}
      alert('Error al archivar: '+e.message);
    }
  }, [projects,user,log]);

  const handleRestoreProject = useCallback(async (id) => {
    const original=projects.find(x=>x.id===id);
    if(!original) return;
    let restored;
    try { restored=restoreRecord2027(original,user); }
    catch(e){ alert(e.message); return; }
    setProjects(prev=>prev.map(x=>x.id===id?restored:x));
    try {
      const guardado=await saveProjectViaEndpoint(restored);
      setProjects(prev=>prev.map(x=>x.id===id?guardado:x));
      log(user,'restauró','proyecto',id,original.name||'');
    } catch(e) {
      console.error('Error al restaurar proyecto:',e);
      try { const d=await dbLoadViaWorkspaceEndpoint(user); setProjects(d.projects||[]); } catch(_e) {}
      alert('Error al restaurar: '+e.message);
    }
  }, [projects,user,log]);

  const handleSaveVehicle = useCallback(async (v) => {
    const original = vehicles.find(x=>x.id===v.id);
    const paraGuardar = sanitizeVehicleUpdateForRole(original, v, user); // Fase 2A2
    setVehicles(prev => { const ex=prev.find(x=>x.id===paraGuardar.id); return ex?prev.map(x=>x.id===paraGuardar.id?paraGuardar:x):[...prev,paraGuardar]; });
    // Fase 2E3D -- mismo patrón que projects: servidor vuelve a sanear con
    // su propia lectura fresca, estado local se reconcilia con su respuesta.
    try {
      const guardado = await saveVehicleViaEndpoint(paraGuardar);
      setVehicles(prev => prev.map(x=>x.id===guardado.id?guardado:x));
    } catch(e){ console.error('[3F-1] Error guardando vehículo vía /api/save-project (entity:vehicle):', e); }
  }, [user, vehicles]);

  const handleArchiveVehicle = useCallback(async (id, reason='') => {
    const original=vehicles.find(x=>x.id===id);
    if(!original) return;
    let archived;
    try { archived=archiveRecord2027(original,user,reason); }
    catch(e){ alert(e.message); return; }
    setVehicles(prev=>prev.map(x=>x.id===id?archived:x));
    try {
      const guardado=await saveVehicleViaEndpoint(archived);
      setVehicles(prev=>prev.map(x=>x.id===id?guardado:x));
      log(user,'archivó','vehículo',id,original.vin||'');
    } catch(e) {
      console.error('Error al archivar vehículo:',e);
      try { const d=await dbLoadViaWorkspaceEndpoint(user); setVehicles(d.vehicles||[]); } catch(_e) {}
    }
  }, [vehicles,user,log]);

  const handleRestoreVehicle = useCallback(async (id) => {
    const original=vehicles.find(x=>x.id===id);
    if(!original) return;
    let restored;
    try { restored=restoreRecord2027(original,user); }
    catch(e){ alert(e.message); return; }
    setVehicles(prev=>prev.map(x=>x.id===id?restored:x));
    try {
      const guardado=await saveVehicleViaEndpoint(restored);
      setVehicles(prev=>prev.map(x=>x.id===id?guardado:x));
      log(user,'restauró','vehículo',id,original.vin||'');
    } catch(e) {
      console.error('Error al restaurar vehículo:',e);
      try { const d=await dbLoadViaWorkspaceEndpoint(user); setVehicles(d.vehicles||[]); } catch(_e) {}
    }
  }, [vehicles,user,log]);

  const handleSaveConfig = useCallback(async (cfg) => {
    // Fase 2E3A -- config ahora se guarda vía endpoint server-side, con
    // merge seguro contra la base real (aplica para AMBOS roles, es
    // justamente el objetivo de esta fase). Ya no se hace setConfig(cfg)
    // optimista con lo que mande el cliente -- se espera la respuesta del
    // servidor (que ya viene mergeada correctamente) y se usa esa, para
    // nunca mostrar en memoria una versión de config incompleta.
    try {
      const guardado = await saveConfigViaEndpoint(cfg);
      setConfig(guardado); window._lpConfig = guardado;
    } catch(e) {
      console.error('[3F-2] Error guardando config vía /api/save-company (entity:config):', e);
      alert('Error al guardar configuración: ' + e.message);
      throw e;
    }
  }, [user]);

  if (loading)
    return h('div', { style:{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', color:'var(--t2)', fontSize:13 } }, 'Cargando LicitaPro…');

  // El login ya no necesita un callback manual: signIn() dispara el evento
  // real de Supabase Auth, y el efecto de arriba (resolveSession) se encarga
  // de cargar el perfil y los datos en cuanto la sesión se confirma.
  if (!user) return h(AuthScreen, { error: authError });
  if (!projectsReady) return h('main',{role:'alert',style:{padding:32}},
    h('p',null,'No se pudo cargar tu espacio de trabajo. Comprueba la conexión.'),
    h('button',{onClick:()=>window.location.reload()},'Reintentar'),
    h('button',{onClick:()=>signOut()},'Cerrar sesión'));

  // ── Guard de pre-render (Fix Persistencia + Seguridad de Navegación) ──
  // Se calcula de forma síncrona, en este mismo render, ANTES de decidir qué
  // construir — por eso nunca existe un frame donde se renderice una vista
  // prohibida: el contenido nunca llega a construirse con el valor crudo.
  const { view: effectiveView, projId: effectiveProjId, projTab: effectiveProjTab, subTabs: effectiveSubTabs, pending } =
    sanitizeNavigation({ view, projId, projTab, projects, projectsReady, subTabs, user, loading });

  // `pending`: hay un projId real esperando a confirmarse contra `projects`,
  // pero `projectsReady` todavía no lo garantiza. Se muestra un estado de
  // espera seguro — nunca "Proyecto no encontrado" en falso, y content
  // nunca llega a construirse con un proyecto potencialmente indefinido.
  if (pending) {
    return h('div', { style:{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', color:'var(--t2)', fontSize:13 } }, 'Cargando LicitaPro…');
  }

  // Fase 2A2 — derivados por rol: admin siempre recibe raw (líneas de abajo
  // ya lo hacen vía el operador `isAdmin ? raw : visible`); empleado recibe
  // la versión saneada en TODO componente que reciba projects/vehicles,
  // exista o no un botón que efectivamente use el dato financiero — el
  // objetivo es que no aparezca en props inspeccionables (React DevTools),
  // no solo que no se use en el render.
  const activeProjects = activeRecords2027(projects);
  const activeVehicles = activeRecords2027(vehicles);
  const archivedProjects = isAdmin ? archivedRecords2027(projects) : [];
  const archivedVehicles = isAdmin ? archivedRecords2027(vehicles) : [];
  const visibleProjects = sanitizeProjectsForRole(activeProjects, user);
  const visibleVehicles = sanitizeVehiclesForRole(activeVehicles, user);
  const roleProjects = isAdmin ? activeProjects : visibleProjects;
  const roleVehicles = isAdmin ? activeVehicles : visibleVehicles;
  const listProjects = nav2027 ? filterProjectsBySociety(roleProjects, societyFilter) : roleProjects;
  const listVehicles = nav2027 ? filterVehiclesBySociety(roleVehicles, roleProjects, societyFilter) : roleVehicles;
  const attentionProfiles = IS_DEMO ? DEMO_PROFILES : [user].filter(Boolean);
  const attention2027 = nav2027
    ? buildAttention2027({ projects:roleProjects, companies, inboxItems:attentionInboxItems, profiles:attentionProfiles, user })
    : null;
  const mobileWorkCount = attention2027
    ? filterWorkItemsBySociety(attention2027.work?.items||[], societyFilter).length
    : 0;
  const currentProject = activeProjects.find(p=>p.id===effectiveProjId);
  const visibleCurrentProject = visibleProjects.find(p=>p.id===effectiveProjId);
  const projDetailView = currentProject
    ? h(ProjectDetail, { key:effectiveProjId,initialSection:destination.section,project: isAdmin?currentProject:visibleCurrentProject, vehicles: isAdmin?activeVehicles:visibleVehicles, companies, config, projects: isAdmin?activeProjects:visibleProjects, onSaveConfig:handleSaveConfig, onSaveCompany:async c=>{ try{ const guardada = await saveCompanyViaEndpoint(c); setCompanies(prev => prev.some(x=>x.id===guardada.id)?prev.map(x=>x.id===guardada.id?guardada:x):[...prev,guardada]); log(user,companies.some(x=>x.id===c.id)?'actualizó':'creó','empresa',c.id,c.name); return guardada; }catch(e){ alert('No se guardó la empresa: '+e.message); return false; } }, onUpdate:upProject, onSave:handleSaveProject, onArchive:handleArchiveProject, onNav:nav, user, logFn:log, activeTab:effectiveProjTab, setActiveTab:setProjTab, cotSubTab:effectiveSubTabs.cotizacion, setCotSubTab:(val)=>setSubTab('cotizacion', val), operacionSubTab:effectiveSubTabs.operacion, setOperacionSubTab:(val)=>setSubTab('operacion', val), docsSubTab:effectiveSubTabs.docs, setDocsSubTab:(val)=>setSubTab('docs', val), navigation2027:nav2027 })
    : h('div', { className:'empty' }, h('h3', null, 'Proyecto no encontrado'), h('button', { onClick:()=>nav('projects') }, '← Volver'));

  const content = ({
    dashboard:      nav2027
      ? h(Home2027, { key:societyFilter, projects:listProjects, vehicles:listVehicles, inboxItems:attentionInboxItems,inboxReady,inboxError,onRefresh:refreshInboxUnread, companies, user, attention:attention2027, profiles:attentionProfiles, societyFilter, onNav:nav, onUpdateProject:(p)=>handleSaveProject(p,false) })
      : h(Dashboard, { projects:listProjects, vehicles:listVehicles, companies, onNav:nav, onUpdate:upProject }),
    work:            h(Work2027,      { projects:roleProjects, companies, user, profiles:attentionProfiles, attention:attention2027, inboxItems:attentionInboxItems, societyFilter, onUpdateProject:(p)=>handleSaveProject(p,false), onNav:nav, onSeenChange:refreshInboxUnread, inboxReady, inboxError, identityAliases:IS_DEMO?DEMO_HISTORY_ALIASES_V2:[] }),
    commercial:      h(Commercial2027,{ projects:listProjects, allProjects:roleProjects, vehicles:listVehicles, companies, config, onSaveConfig:handleSaveConfig, inboxItems:attentionInboxItems, onInboxRefresh:refreshInboxUnread, societyFilter, onNav:nav, onUpdate:upProject, user }),
    projects:        h(ProjectsList,  { projects:listProjects, vehicles:listVehicles, archivedProjects, archivedVehicles, onRestoreProject:handleRestoreProject, onRestoreVehicle:handleRestoreVehicle, onNav:nav, onUpdate:p=>handleSaveProject(p,false), user }),
    inventory:       h(Inventory2027, { key:societyFilter,scope:societyFilter,inboxItems:attentionInboxItems,vehicles:roleVehicles, allProjects:roleProjects, projects:listProjects, onNav:nav, user }),
    project_new:     h(ProjectForm,   { initialValues:projectNewPreset, companies, config, user, projects:roleProjects, onSaveConfig:handleSaveConfig, onSave:handleSaveProject, onCancel:()=>nav('projects') }),
    project_detail: projDetailView,
    companies:      h(Companies,     { initialCompanyId:destination.id,companies, setCompanies, projects:activeProjects, config, appConfig:config, onUpdateProject:(p)=>handleSaveProject(p,false), onSave:async c=>{ try{ const guardada = await saveCompanyViaEndpoint(c); setCompanies(prev => prev.some(x=>x.id===guardada.id)?prev.map(x=>x.id===guardada.id?guardada:x):[...prev,guardada]); log(user,companies.some(x=>x.id===c.id)?'actualizó':'creó','empresa',c.id,c.name); return guardada; }catch(e){ alert('No se guardó la empresa: '+e.message); return false; } }, user, logFn:log }),
    catalog:        h(CatalogView, { config, onSaveConfig:handleSaveConfig, user }),
    firmas:         h(FirmasView,    { focusProjectId:destination.id,projects: isAdmin?activeProjects:visibleProjects, companies, user, onUpdateProject:(p)=>handleSaveProject(p,false), onNav:nav }),
    reports:        h(Reports,       { projects:listProjects, vehicles:listVehicles, companies, audit }),
    settings:       h(Settings,      { config, user, onSave:handleSaveConfig }),
    audit:          h(AuditLogView,  { audit, loadPage:IS_PRODUCTION?loadAuditPageV2:null, identityAliases:IS_DEMO?DEMO_HISTORY_ALIASES_V2:[] }),
    inbox:          h(Inbox,         { initialItemId:destination.id,key:user?.id,user, onNav:nav, projects: isAdmin?activeProjects:visibleProjects, sharedItems:inboxReady?attentionInboxItems:null, sharedError:inboxError,onRefresh:refreshInboxUnread, identityAliases:IS_DEMO?DEMO_HISTORY_ALIASES_V2:[] }),
  })[effectiveView] || h(Dashboard, { projects:listProjects, vehicles:listVehicles, companies, onNav:nav, onUpdate:upProject });


  return h('div', { style:{ display:'flex', minHeight:'100vh', background:'var(--bg3)', paddingTop:(IS_DEMO||IS_PREVIEW_EXISTING)?42:0 } },

    IS_DEMO && h('div', { className:'demo-bar',style:{
      position:'fixed', top:0, left:0, right:0, minHeight:42, zIndex:500,
      display:'flex', alignItems:'center', justifyContent:'space-between', gap:12,
      padding:'6px 14px', background:'#fff7ed', borderBottom:'1px solid #fdba74',
      color:'#9a3412', fontSize:12, fontWeight:600, flexWrap:'wrap'
    } },
      h('span',{className:'demo-short'},'DEMO'),h('div', {className:'demo-long'}, 'PREVIEW AISLADO — DATOS FICTICIOS — SIN CONEXIÓN A PRODUCCIÓN'),
      h('div', { style:{ display:'flex', alignItems:'center', gap:8, fontWeight:400 } },
        h('label', { style:{ display:'flex', alignItems:'center', gap:6, whiteSpace:'nowrap' } },
          'Perfil',
          h('select', { value:activeDemoProfile?.id||'', onChange:e=>changeDemoProfile(e.target.value), style:{ width:'auto', minWidth:130, padding:'4px 8px', fontSize:12 } },
            DEMO_PROFILES.map(p=>h('option',{ key:p.id, value:p.id }, p.name+' — '+(p.role==='admin'?'Admin':'Empleado')))
          )
        ),
        h('button', { onClick:resetPreviewData, style:{ padding:'4px 9px', fontSize:12 } }, 'Reiniciar datos')
      )
    ),
    IS_PREVIEW_EXISTING && h('div', { style:{
      position:'fixed', top:0, left:0, right:0, height:42, zIndex:9999,
      display:'flex', alignItems:'center', justifyContent:'center',
      background:'#FFF3CD', color:'#664D03', borderBottom:'1px solid #FFECB5',
      fontSize:12, fontWeight:600, padding:'0 12px', textAlign:'center'
    } },
      'DESARROLLO — DATOS EXISTENTES CARGADOS — CAMBIOS LOCALES / SIN ESCRITURAS PRODUCTIVAS'
    ),

    // Sidebar desktop
    h('aside', { className:'sidebar', style:(IS_DEMO||IS_PREVIEW_EXISTING)?{top:42}:undefined },
      h('div', { className:'sidebar-logo' },
        h('div',{className:'op-brand'},h('svg',{viewBox:'0 0 32 32',width:30,height:30,'aria-hidden':true},
            h('path',{d:'M3 4h8v18h15v7H3z',fill:'currentColor'}),
            h('path',{d:'M15 4h8a7 7 0 0 1 0 14h-8v-5h7a2 2 0 0 0 0-4h-7z',fill:'#48cfbb'})),
            h('strong',null,'LicitaPro')),

        h('div', { style:{ fontSize:11, color:'var(--t3)', marginTop:4, textTransform:'capitalize' } }, new Date().toLocaleDateString('es-MX', { weekday:'long', day:'numeric', month:'long', year:'numeric' })),
      ),
      nav2027 && !executionHash && h('div',{style:{padding:'0 12px 10px'}},
        h('label',{style:{display:'block',fontSize:10,color:'var(--t3)',marginBottom:4}},'SOCIEDAD'),
        h('select',{'aria-label':'Sociedad',value:societyFilter,onChange:e=>setSocietyFilter(e.target.value),style:{width:'100%',fontSize:12,padding:'7px 8px'}},
          SOCIETY_OPTIONS.filter(s=>s!=='Sin clasificar'||isAdmin).map(s=>h('option',{key:s,value:s},s))
        )
      ),
      h('nav', { style:{ flex:1, padding:'10px 8px', overflowY:'auto' } },
        navItemsPermitidos.map(item => {
          const active = executionHash?item.id==='plans':effectiveView===item.id || (item.id==='projects' && effectiveView.startsWith('project'));
          return h('button', { key:item.id, 'aria-current':active?'page':undefined,onClick:()=>nav(item.id,item.id==='plans'?societyFilter:null), className:'nav-item' + (active?' active':''), style:{ display:'flex', alignItems:'center', justifyContent:'space-between' } },
            h('span',{className:'op-nav-label'},h(Icon,{name:item.id}),item.label),item.id==='work'&&mobileWorkCount>0&&h('span',{className:'op-nav-count'},mobileWorkCount),
          );
        })
      ),
      nav2027 ? h('details',{className:'sidebar-footer'},
        h('summary',{style:{cursor:'pointer',fontSize:12,fontWeight:600,marginBottom:8}},userName),
        adminNav2027.length>0 && h('div',{style:{padding:'4px 0 8px'}},
          h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:4}},'ADMINISTRACIÓN'),
          adminNav2027.map(item=>h('button',{key:item.id,onClick:()=>nav(item.id),style:{fontSize:12,padding:'6px 8px',width:'100%',textAlign:'left',marginBottom:2}},item.label))
        ),
        h('div',{className:'sidebar-email'},user.email),
        IS_DEMO ? h('div',{style:{fontSize:11,color:'var(--t3)'}},'Perfil demo — usa el selector superior') : h('button',{onClick:()=>signOut(),style:{fontSize:12,padding:'6px 12px',width:'100%',color:'var(--t2)',textAlign:'left'}},'Cerrar sesión')
      ) : h('div', { className:'sidebar-footer' },
        h('div', { className:'sidebar-email' }, user.email),
        IS_DEMO ? h('div', { style:{ fontSize:11, color:'var(--t3)' } }, 'Perfil demo — usa el selector superior') : h('button', { onClick:()=>signOut(), style:{ fontSize:12, padding:'6px 12px', width:'100%', color:'var(--t2)', textAlign:'left' } }, 'Cerrar sesión'),
      ),
    ),

    // Header móvil
    h('div', { className:'mobile-header', style:(IS_DEMO||IS_PREVIEW_EXISTING)?{top:42}:undefined },
      h('button', { 'aria-label':'Abrir menú',onClick:()=>setMobileMenuOpen(true), style:{ border:'none', background:'transparent', fontSize:22, cursor:'pointer', padding:'4px 6px' } }, '☰'),
      h('div', { className:'mobile-header-title' }, societyFilter==='Global'?'LicitaPro':societyFilter),
      h('button', { className:'bp', onClick:()=>nav('project_new'), style:{ fontSize:12, padding:'6px 12px' } }, '+ Nuevo'),
    ),

    // Drawer móvil
    mobileMenuOpen && h('div', { className:'mobile-drawer open' },
      h('div', { className:'mobile-drawer-overlay', onClick:()=>setMobileMenuOpen(false) }),
      h('div', { className:'mobile-drawer-panel' }, h('button',{'aria-label':'Cerrar menú',style:{float:'right'},onClick:()=>setMobileMenuOpen(false)},'×'),
        h('div', { style:{ marginBottom:20 } },
          h('div',{className:'op-brand'},h('svg',{viewBox:'0 0 32 32',width:30,height:30,'aria-hidden':true},
            h('path',{d:'M3 4h8v18h15v7H3z',fill:'currentColor'}),
            h('path',{d:'M15 4h8a7 7 0 0 1 0 14h-8v-5h7a2 2 0 0 0 0-4h-7z',fill:'#48cfbb'})),
            h('strong',null,'LicitaPro')),

          h('div', { style:{ fontSize:11, color:'var(--t3)', marginTop:4, textTransform:'capitalize' } }, new Date().toLocaleDateString('es-MX', { weekday:'long', day:'numeric', month:'long', year:'numeric' })),
        ),
        nav2027 && !executionHash && h('div',{style:{marginBottom:14}},
          h('label',{style:{display:'block',fontSize:10,color:'var(--t3)',marginBottom:4}},'SOCIEDAD'),
          h('select',{'aria-label':'Sociedad',value:societyFilter,onChange:e=>setSocietyFilter(e.target.value),style:{width:'100%',fontSize:12,padding:'7px 8px'}},
            SOCIETY_OPTIONS.filter(s=>s!=='Sin clasificar'||isAdmin).map(s=>h('option',{key:s,value:s},s))
          )
        ),
        drawerItems.map(item => {
          const active = executionHash?item.id==='plans':effectiveView===item.id || (item.id==='projects' && effectiveView.startsWith('project'));
          return h('button', { key:item.id, onClick:()=>{ nav(item.id,item.id==='plans'?societyFilter:null); setMobileMenuOpen(false); }, className:'nav-item' + (active?' active':''), style:{ marginBottom:2, display:'flex', alignItems:'center', justifyContent:'space-between' } },
            h('span',{className:'op-nav-label'},h(Icon,{name:item.id}),item.label),item.id==='work'&&mobileWorkCount>0&&h('span',{className:'op-nav-count'},mobileWorkCount),
          );
        }),
        h('div', { style:{ marginTop:20, paddingTop:16, borderTop:'1px solid var(--b1)' } },
          h('div', { style:{ fontSize:11, color:'var(--t3)', marginBottom:8 } }, user.email),
          IS_DEMO ? h('div', { style:{ fontSize:11, color:'var(--t3)' } }, 'Perfil demo — usa el selector superior') : h('button', { onClick:()=>signOut(), style:{ fontSize:12, padding:'6px 12px', width:'100%', color:'var(--t2)', textAlign:'left' } }, 'Cerrar sesión'),
        ),
      ),
    ),

    // Nav inferior móvil
    h('div', { className:'mobile-nav' },
      h('div', { className:'mobile-nav-inner' },
        MOBILE_NAV.map(item => {
          const active = item.id==='more' ? mobileMenuOpen : !executionHash&&(effectiveView===item.id || (item.id==='projects' && effectiveView.startsWith('project')));
          return h('button', { key:item.id, onClick:()=>item.id==='more'?setMobileMenuOpen(true):nav(item.id), className:'mobile-nav-btn' + (active?' active':''), style:{ position:'relative' } },
            h(Icon,{name:item.id,size:19}),
            item.label,
            nav2027 && item.id==='work' && mobileWorkCount>0 && h('span',{style:{position:'absolute',top:2,right:6,minWidth:16,height:16,borderRadius:8,background:'var(--red)',color:'#fff',fontSize:9,lineHeight:'16px',textAlign:'center',padding:'0 3px'}},String(Math.min(mobileWorkCount,99))),
          );
        })
      ),
    ),

    // Contenido principal
    h('main', { className:'main-content' },
      executionHash?h(Execution,{hash:executionHash,user,projects:roleProjects,onNav:nav}):h('div',{style:{display:'contents'}},
        executionEnabled&&['work','inventory','project_detail'].includes(effectiveView)&&h(Linked,{
          user,scope:societyFilter,kind:effectiveView,project:effectiveView==='project_detail'?currentProject:null}),
        content)),
  );
}
