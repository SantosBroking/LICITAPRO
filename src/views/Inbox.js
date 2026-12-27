import {OC_LABEL_V2,linkedOCV2} from '../lib/oc_v2.js';
import {actorLabelV2,DEMO_HISTORY_ALIASES_V2} from '../lib/actor_identity_v2.js';
import { isExclusiveApproverV2 } from '../lib/authorizers2027.js';
import { h, useState, useEffect, useRef } from '../lib/core.js';
import { updateInboxItem, markInboxSeen, createInboxItem, commentOnInboxItem, actualizarFirmaInboxItem, uploadFileToStorage, abrirArchivo } from '../lib/supabase.js';
import { avisarDocumentoFirmadoSubidoInbox, avisarVistoBuenoFinalInbox, avisarFirmaRechazadaInbox } from '../lib/inbox_firma_emails.js'; // Fase 3D-B3
import { getPermissions } from '../lib/permissions.js';
import { normalizeProjectName } from '../lib/utils.js';
import {
  INBOX_TIPOS, INBOX_TIPO_LABELS, INBOX_ESTATUS, INBOX_ESTATUS_LABELS,
  INBOX_PRIORIDADES, INBOX_PRIORIDAD_LABELS, INBOX_ACCIONES, INBOX_ACCION_LABELS,
  INBOX_DOCUMENTO_TIPO_LABELS, INBOX_FIRMA_STATUS_LABELS,
  esProyectoPerdido,
} from '../lib/constants.js';

// Fase 2F3/2G — Inbox / Centro de aprobaciones / Peticiones internas.
// Componente autocontenido: carga sus propios datos vía listInboxItems()
// (mismo patrón ya usado por otras vistas que importan directo de
// supabase.js -- Admin.js, Vehicles.js, Cotizacion.js, etc.). Nunca recibe
// ni construye un snapshot de proyecto; solo lee/crea referencias livianas
// (data jsonb con allowlist explícita, ver api/inbox-create.js).

const STATUS_COLORS = {
  pendiente: { bg:'#E6F1FB', tx:'#1A4480' },
  en_revision: { bg:'#FAEEDA', tx:'#633806' },
  aprobado: { bg:'#E1F5EE', tx:'#085041' },
  rechazado: { bg:'#FCEBEB', tx:'#791F1F' },
  cambios_solicitados: { bg:'#FAEEDA', tx:'#633806' },
  revisado: { bg:'#E1F5EE', tx:'#085041' },
  cerrado: { bg:'var(--bg2)', tx:'var(--t2)' },
};
const PRIORIDAD_COLORS = {
  baja: { bg:'var(--bg2)', tx:'var(--t2)' },
  media: { bg:'#E6F1FB', tx:'#1A4480' },
  alta: { bg:'#FAEEDA', tx:'#633806' },
  urgente: { bg:'#FCEBEB', tx:'#791F1F' },
};
const ESTATUS_FINALES = ['aprobado', 'rechazado', 'revisado', 'cerrado'];

const formatearFecha = (f) => f ? new Date(f).toLocaleString('es-MX') : '—';

function BadgeEstatus({ status }) {
  const col = STATUS_COLORS[status] || STATUS_COLORS.pendiente;
  return h('span', { style:{ fontSize:11, padding:'3px 12px', borderRadius:12, background:col.bg, color:col.tx, fontWeight:500, whiteSpace:'nowrap' } }, INBOX_ESTATUS_LABELS[status]||status);
}
function BadgePrioridad({ prioridad }) {
  if (!prioridad) return null;
  const col = PRIORIDAD_COLORS[prioridad] || PRIORIDAD_COLORS.media;
  return h('span', { style:{ fontSize:10, padding:'2px 9px', borderRadius:10, background:col.bg, color:col.tx, fontWeight:600, whiteSpace:'nowrap' } }, (INBOX_PRIORIDAD_LABELS[prioridad]||prioridad).toUpperCase());
}

export function Inbox({ initialItemId,user, onNav, projects, sharedItems, sharedError, onRefresh, identityAliases=[] }) {
  const items=Array.isArray(sharedItems)?sharedItems:null; // única respuesta de App para lista, contador y atención
  const [error, setError] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('todos');
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [filtroPrioridad, setFiltroPrioridad] = useState('todos');
  const [filtroProyecto, setFiltroProyecto] = useState('todos');
  const [filtroCreador, setFiltroCreador] = useState('todos');
  const [soloNoLeidos, setSoloNoLeidos] = useState(false);
  const [comentarios, setComentarios] = useState({});
  const [respuestas, setRespuestas] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [expandidoId, setExpandidoId] = useState(initialItemId||null);
  const [showNueva, setShowNueva] = useState(false);
  const [subiendoFirmaId, setSubiendoFirmaId] = useState(null);
  const fileInputRefs = useRef({});
  const isAdmin = getPermissions(user).isAdmin;
  // Fase 2F4: campo de "visto" según el rol -- admin usa seen_by_admin_at,
  // empleado usa seen_by_creator_at (dentro de sus propios pendientes o
  // los que le asignen, Fase 2G).
  const campoVisto = isAdmin ? 'seen_by_admin_at' : 'seen_by_creator_at';
  // Abrir una solicitud no da por leídas las demás.
  const sinLeerAlCargar=new Set((items||[]).filter(i=>!i[campoVisto]).map(i=>i.id));
  const marking=useRef(null);
  const focused=useRef(false);
  useEffect(()=>{
    const item=items?.find(i=>i.id===expandidoId);
    if(!item||linkedOCV2(projects||[],item))return;
    if(!focused.current&&item.id===initialItemId){
      focused.current=true;
      document.getElementById('request-'+item.id)?.focus();
    }
    if(item[campoVisto]||marking.current===item.id)return;
    marking.current=item.id;
    markInboxSeen({ids:[item.id]}).then(()=>onRefresh()).catch(()=>{
      setError('No se pudo marcar la solicitud como leída.');
    }).finally(()=>{marking.current=null;});
  },[items,expandidoId]);
  const cargar=async()=>{
    setError('');
    try {
      const result=await onRefresh();
      if(!result)throw new Error('No se recibió una respuesta actualizada.');

    }catch(e){setError('No se pudo cargar el inbox: '+e.message);}
  };

  const accionar = async (id, status) => {
    setBusyId(id);
    try { await updateInboxItem(id, status, comentarios[id] || ''); await cargar(); }
    catch(e) { alert('Error al actualizar: ' + e.message); }
    setBusyId(null);
  };

  const responder = async (id) => {
    const mensaje = (respuestas[id]||'').trim();
    if (!mensaje) return;
    setBusyId(id);
    try {
      await commentOnInboxItem(id, mensaje);
      setRespuestas(p => ({ ...p, [id]: '' }));
      await cargar();
    } catch(e) { alert('Error al responder: ' + e.message); }
    setBusyId(null);
  };

  // Fase 3D-B2 -- flujo específico de firma, EXCLUSIVO de items
  // type==='firma_documento'. "Aprobar para firma" reutiliza el modo B ya
  // existente (accionar/updateInboxItem) sin ningún cambio -- solo cambia
  // el status a 'aprobado', data.firmaStatus se queda igual
  // ('pendiente_firma', el firmante todavía no ha subido nada).
  const aprobarParaFirma = (id) => accionar(id, 'aprobado');

  // Subir el documento firmado -- solo lo usa el firmante asignado. Sube
  // el archivo a Storage con uploadFileToStorage() (ya existente, valida
  // tipo/tamaño internamente, sin tocar policies), y guarda la URL/nombre/
  // mime + firmaStatus:'firmado' vía el modo D del endpoint.
  const subirDocumentoFirmado = async (item, file) => {
    if (!file) return;
    setSubiendoFirmaId(item.id);
    try {
      const folioParaRuta = (item.data && item.data.documentoFolio) || item.id;
      const path = 'firmas/' + (item.project_id||'sin-proyecto') + '/' + folioParaRuta + '/' + Date.now() + '_' + file.name;
      const url = await uploadFileToStorage(path, file);
      if (!url) { alert('No se pudo subir el archivo (tipo o tamaño no permitido).'); setSubiendoFirmaId(null); return; }
      await actualizarFirmaInboxItem(item.id, { documentoUrl:url, documentoNombre:file.name, documentoMime:file.type||'', firmaStatus:'firmado' });
      // Fase 3D-B3 -- correo a quien creó la solicitud (created_by),
      // disparado desde el CLIENTE tras la escritura exitosa. Si el
      // correo falla, el documento YA quedó guardado -- no se revierte.
      try {
        await avisarDocumentoFirmadoSubidoInbox({
          documentoFolio: item.data?.documentoFolio||'', folioProyecto: item.data?.folioProyecto||'',
          proyectoNombre: (projects||[]).find(p=>p.id===item.project_id)?.name,
          subidoPorEmail: user?.email, subidoPorNombre: user?.name, creadorEmail: item.created_by,
        });
      } catch(eCorreo) { console.error('[3D-B3] Documento firmado guardado, pero el correo no se pudo enviar:', eCorreo); }
      await cargar();
      alert('✅ Documento firmado subido correctamente.');
    } catch(e) { alert('Error al subir el documento firmado: ' + e.message); }
    setSubiendoFirmaId(null);
  };

  // Dar visto bueno final -- solo admin. Cierra el pendiente en la misma
  // escritura (firmaStatus:'visto_final' + status:'cerrado', atómico).
  const darVistoBuenoFinal = async (item) => {
    if (!confirm('¿Dar visto bueno final? El pendiente quedará cerrado.')) return;
    setBusyId(item.id);
    try {
      await actualizarFirmaInboxItem(item.id, { firmaStatus:'visto_final', cerrar:true });
      // Fase 3D-B3 -- correo a creador y firmante (deduplicado si
      // coinciden), disparado desde el CLIENTE tras el cierre exitoso.
      try {
        await avisarVistoBuenoFinalInbox({
          documentoFolio: item.data?.documentoFolio||'', folioProyecto: item.data?.folioProyecto||'',
          proyectoNombre: (projects||[]).find(p=>p.id===item.project_id)?.name,
          creadorEmail: item.created_by, firmanteEmail: item.assigned_to || item.data?.firmanteEmail,
        });
      } catch(eCorreo) { console.error('[3D-B3] Visto bueno final guardado, pero el correo no se pudo enviar:', eCorreo); }
      await cargar();
    } catch(e) { alert('Error al dar visto bueno final: ' + e.message); }
    setBusyId(null);
  };

  // Fase 3D-B3 -- rechazar/pedir cambios EXCLUSIVO del bloque de botones
  // de firma_documento (no toca la fila genérica de admin usada por el
  // resto de tipos de pendiente, ni accionar() en sí). Reutiliza
  // accionar() tal cual, y ADEMÁS envía el correo D a quien creó la
  // solicitud.
  const rechazarFirmaConCorreo = async (item, status) => {
    await accionar(item.id, status);
    try {
      await avisarFirmaRechazadaInbox({
        documentoFolio: item.data?.documentoFolio||'', folioProyecto: item.data?.folioProyecto||'',
        proyectoNombre: (projects||[]).find(p=>p.id===item.project_id)?.name,
        creadorEmail: item.created_by, comentario: comentarios[item.id]||'', esRechazo: status==='rechazado',
      });
    } catch(eCorreo) { console.error('[3D-B3] Estatus actualizado, pero el correo no se pudo enviar:', eCorreo); }
  };

  const verDocumentoFirmado = (item) => { if (item.data && item.data.documentoUrl) abrirArchivo(item.data.documentoUrl); };

  if (items === null) return h('div', { className:'empty' }, h('p', null, 'Cargando pendientes...'));

  // Fase 2G -- filtros ampliados: estatus, tipo, prioridad, proyecto,
  // creado por, no leídos/todos.
  const creadores = [...new Set(items.map(i=>i.created_by).filter(Boolean))];
  const filtrados = items.filter(i => !linkedOCV2(projects||[],i) &&
    (filtroStatus==='todos' || i.status===filtroStatus) &&
    (filtroTipo==='todos' || i.type===filtroTipo) &&
    (filtroPrioridad==='todos' || (i.data&&i.data.prioridad)===filtroPrioridad) &&
    (filtroProyecto==='todos' || i.project_id===filtroProyecto) &&
    (filtroCreador==='todos' || i.created_by===filtroCreador) &&
    (!soloNoLeidos || expandidoId===i.id || sinLeerAlCargar.has(i.id))
  );

  return h('div', null,
    h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:10, marginBottom:4 } },
      h('div', null,
        h('div', { style:{ fontSize:20, fontWeight:500 } }, isAdmin ? 'Inbox / Centro de aprobaciones' : 'Mis pendientes'),
        h('div', { style:{ fontSize:13, color:'var(--t2)' } },
          isAdmin ? 'Peticiones de empleados esperando revisión.' : 'Tus peticiones y las que te asignen.'),
      ),
      h('button', { onClick:()=>setShowNueva(true), style:{ fontSize:12, padding:'8px 16px', background:'var(--blue)', color:'#fff', border:'none', borderRadius:'var(--r)', cursor:'pointer', fontWeight:500 } }, '+ Nueva petición'),
    ),
    h('div', { style:{ height:12 } }),
    (error||sharedError) && h('div', { style:{ color:'var(--red)', marginBottom:12, fontSize:13, padding:'8px 12px', background:'#FCEBEB', borderRadius:8 } }, error||sharedError,h('button',{onClick:cargar},'Reintentar')),

    // ══ Filtros ══
    h('div', { style:{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' } },
      h('select', { value:filtroStatus, onChange:e=>setFiltroStatus(e.target.value), style:{ fontSize:12, padding:'6px 10px', borderRadius:6, border:'1px solid var(--b2)' } },
        h('option', { value:'todos' }, 'Todos los estatus'),
        INBOX_ESTATUS.map(s => h('option', { key:s, value:s }, INBOX_ESTATUS_LABELS[s])),
      ),
      h('select', { value:filtroTipo, onChange:e=>setFiltroTipo(e.target.value), style:{ fontSize:12, padding:'6px 10px', borderRadius:6, border:'1px solid var(--b2)' } },
        h('option', { value:'todos' }, 'Todos los tipos'),
        INBOX_TIPOS.map(t => h('option', { key:t, value:t }, INBOX_TIPO_LABELS[t])),
      ),
      h('select', { value:filtroPrioridad, onChange:e=>setFiltroPrioridad(e.target.value), style:{ fontSize:12, padding:'6px 10px', borderRadius:6, border:'1px solid var(--b2)' } },
        h('option', { value:'todos' }, 'Toda prioridad'),
        INBOX_PRIORIDADES.map(p => h('option', { key:p, value:p }, INBOX_PRIORIDAD_LABELS[p])),
      ),
      h('select', { value:filtroProyecto, onChange:e=>setFiltroProyecto(e.target.value), style:{ fontSize:12, padding:'6px 10px', borderRadius:6, border:'1px solid var(--b2)', maxWidth:180 } },
        h('option', { value:'todos' }, 'Todos los proyectos'),
        (projects||[]).map(p => h('option', { key:p.id, value:p.id }, normalizeProjectName(p.name))),
      ),
      isAdmin && h('select', { value:filtroCreador, onChange:e=>setFiltroCreador(e.target.value), style:{ fontSize:12, padding:'6px 10px', borderRadius:6, border:'1px solid var(--b2)' } },
        h('option', { value:'todos' }, 'Todos los creadores'),
        creadores.map(c => h('option', { key:c, value:c }, c)),
      ),
      h('label', { style:{ display:'flex', alignItems:'center', gap:5, fontSize:12, color:'var(--t2)', cursor:'pointer' } },
        h('input', { type:'checkbox', checked:soloNoLeidos, onChange:e=>setSoloNoLeidos(e.target.checked) }),
        'Solo no leídos',
      ),
      h('button', { onClick:cargar, style:{ fontSize:12, padding:'6px 12px', background:'var(--bg2)', border:'1px solid var(--b2)', borderRadius:6, cursor:'pointer' } }, '↻ Actualizar'),
    ),

    initialItemId&&!items.some(i=>i.id===initialItemId)&&h('p',{role:'status'},'La solicitud ya no está disponible.'),
    isAdmin&&h('section',{className:'card',style:{marginBottom:12}},h('strong',null,'Órdenes de compra — estado actual'),(projects||[]).flatMap(p=>(p.ordenesCompra||[]).filter(o=>o.ocStateV2).map(o=>h('div',{key:p.id+':'+o.id,style:{padding:'7px 0'}},h('span',null,(o.folio||o.id)+' · '+p.name+' · '+OC_LABEL_V2[o.ocStateV2]),' ',h('button',{onClick:()=>onNav(o.ocStateV2==='firma'?'firmas':'project_detail',p.id,'docs')},o.ocStateV2==='firma'?'Ir a Firma':'Ver proyecto'))))),
    filtrados.length===0
      ? h('div', { className:'card', style:{ textAlign:'center', padding:30, color:'var(--t2)', fontSize:13 } }, 'Sin pendientes con estos filtros.')
      : h('div', { style:{ display:'flex', flexDirection:'column', gap:10 } }, filtrados.map(item => {
          const proyecto = (projects || []).find(p => p.id === item.project_id);
          const noLeido = sinLeerAlCargar.has(item.id);
          const prioridad = item.data && item.data.prioridad;
          const expandido = expandidoId === item.id;
          return h('div', { key:item.id, className:'card', style: noLeido ? { background:'#FFF8F0', borderLeft:'3px solid var(--red)' } : {} },
            // ── Cabecera de tarjeta (siempre visible, clic expande/colapsa) ──
            h('div', { id:'request-'+item.id,role:'button',tabIndex:0,'aria-expanded':expandido,
              onKeyDown:e=>{if(e.target===e.currentTarget&&['Enter',' '].includes(e.key)){e.preventDefault();e.currentTarget.click();}},
              onClick:()=>setExpandidoId(expandido?null:item.id), style:{ cursor:'pointer',scrollMarginTop:125 } },
              h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8, flexWrap:'wrap' } },
                h('div', { style:{ minWidth:0, flex:1 } },
                  h('div', { style:{ fontSize:14, fontWeight:noLeido?700:500, display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' } },
                    noLeido && h('span', { style:{ width:8, height:8, borderRadius:'50%', background:'var(--red)', display:'inline-block', flexShrink:0 } }),
                    item.title,
                    h(BadgePrioridad, { prioridad }),
                  ),
                  // Fase 3I-2d -- metadata en líneas separadas. Antes era
                  // una sola concatenación (tipo · proyecto · folio ·
                  // creador · fecha) que en móvil se apretaba y cortaba.
                  // `inbox-meta` la apila en celular y la deja en línea en
                  // escritorio (una sola estructura, sin duplicar markup).
                  h('div', { className:'inbox-meta', style:{ fontSize:11, color:'var(--t2)', marginTop:3 } },
                    h('span', null, INBOX_TIPO_LABELS[item.type]||item.type),
                    h('span', { className:'sep' }, ' · '),
                    h('span', null, (proyecto ? normalizeProjectName(proyecto.name) : (item.project_id || 'sin proyecto')),
                      (proyecto && proyecto.folioProyecto) ? ' ('+proyecto.folioProyecto+')' : ''),
                    h('span', { className:'sep' }, ' · '),
                    h('span', null, actorLabelV2(item.created_by,identityAliases)),
                    h('span', { className:'sep' }, ' · '),
                    h('span', null, item.created_at ? new Date(item.created_at).toLocaleString('es-MX') : '—'),
                  ),
                  !expandido && item.message && h('div', { className:'inbox-msg', style:{ fontSize:12, color:'var(--t1)', marginTop:6, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' } }, item.message),
                ),
                h(BadgeEstatus, { status:item.status }),
              ),
            ),

            // ── Detalle expandido ──
            expandido && h('div', { style:{ marginTop:12, paddingTop:12, borderTop:'.5px solid var(--b3)' } },
              item.message && h('div', { style:{ fontSize:13, color:'var(--t1)', marginBottom:10, whiteSpace:'pre-wrap' } }, item.message),
              h('div', { style:{ display:'flex', gap:14, flexWrap:'wrap', fontSize:11, color:'var(--t2)', marginBottom:10 } },
                item.data?.accionSolicitada && h('div', null, 'Acción solicitada: ', h('b', null, INBOX_ACCION_LABELS[item.data.accionSolicitada]||item.data.accionSolicitada)),
                item.data?.referenciaLabel && h('div', null, 'Referencia: ', h('b', null, item.data.referenciaLabel)),
                item.data?.dueDate && h('div', null, 'Fecha límite: ', h('b', null, item.data.dueDate)),
                item.assigned_to && h('div', null, 'Asignado a: ', h('b', null, actorLabelV2(item.assigned_to,identityAliases))),
              ),
              // Fase 3D-B2 -- bloque especial, EXCLUSIVO de items
              // type==='firma_documento'. Nunca muestra nada financiero --
              // solo referencias livianas ya guardadas en data (mismo
              // criterio de siempre).
              item.type === 'firma_documento' && h('div', { style:{ display:'flex', flexDirection:'column', gap:4, fontSize:12, color:'var(--t1)', marginBottom:10, padding:'10px 12px', background:'var(--bg2)', borderRadius:8 } },
                item.data?.documentoTipo && h('div', null, 'Documento: ', h('b', null, INBOX_DOCUMENTO_TIPO_LABELS[item.data.documentoTipo]||item.data.documentoTipo)),
                item.data?.documentoFolio && h('div', null, 'Folio documento: ', h('b', { style:{ fontFamily:'monospace' } }, item.data.documentoFolio)),
                item.data?.folioProyecto && h('div', null, 'Folio proyecto: ', h('b', { style:{ fontFamily:'monospace' } }, item.data.folioProyecto)),
                (item.data?.firmante || item.data?.firmanteEmail) && h('div', null, 'Firmante: ', h('b', null, item.data.firmante || item.data.firmanteEmail)),
                item.data?.firmaStatus && h('div', null, 'Estado firma: ', h('b', null, INBOX_FIRMA_STATUS_LABELS[item.data.firmaStatus]||item.data.firmaStatus)),
                item.data?.documentoUrl && h('button', { onClick:(e)=>{e.stopPropagation();verDocumentoFirmado(item);}, style:{ fontSize:11, color:'var(--blue)', background:'transparent', border:'none', cursor:'pointer', padding:0, marginTop:4, textAlign:'left' } }, '📄 Ver documento firmado ('+(item.data.documentoNombre||'archivo')+')'),
              ),
              item.project_id && h('button', { onClick:(e)=>{e.stopPropagation();onNav('project_detail', item.project_id);}, style:{ fontSize:11, color:'var(--blue)', background:'transparent', border:'none', cursor:'pointer', padding:0, marginBottom:10, display:'block' } }, 'Ver proyecto →'),
              (item.history||[]).length>0 && h('div', { style:{ marginBottom:10 } },
                h('div', { style:{ fontSize:11, color:'var(--t2)', fontWeight:600, marginBottom:6 } }, 'Historial ('+item.history.length+')'),
                h('div', { style:{ display:'flex', flexDirection:'column', gap:4 } },
                  item.history.map((h_,i) => h('div', { key:i, style:{ fontSize:11, color:'var(--t2)' } },
                    h('b', null, h_.por), ' — ', (h_.accion==='comentario'?'comentó':(INBOX_ESTATUS_LABELS[h_.accion]||h_.accion)), (h_.comentario?': "'+h_.comentario+'"':''), ' · ', formatearFecha(h_.fecha))),
                ),
              ),
              // Fase 3D-B2 -- botones específicos del flujo de firma
              // (type==='firma_documento'). Reemplazan la fila genérica de
              // admin para este tipo -- ver la fila genérica de abajo, que
              // ahora se excluye explícitamente para firma_documento.
              item.type === 'firma_documento' && h('div', { onClick:e=>e.stopPropagation(), style:{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:10 } },
                isAdmin && item.data?.firmaStatus==='pendiente_firma' && item.status==='pendiente' && h('button', { disabled:busyId===item.id, onClick:()=>aprobarParaFirma(item.id), style:{ fontSize:12, padding:'6px 12px', background:'var(--green)', color:'#fff', border:'none', borderRadius:6, cursor:'pointer' } }, 'Aprobar para firma'),
                !isAdmin && item.data?.firmaStatus==='pendiente_firma' && (item.assigned_to===user?.email || item.data?.firmanteEmail===user?.email) && h('div', null,
                  h('input', { ref:el=>fileInputRefs.current[item.id]=el, type:'file', accept:'application/pdf,image/*', style:{ display:'none' }, onChange:e=>{ subirDocumentoFirmado(item, e.target.files[0]); e.target.value=''; } }),
                  h('button', { disabled:subiendoFirmaId===item.id, onClick:()=>fileInputRefs.current[item.id]&&fileInputRefs.current[item.id].click(), style:{ fontSize:12, padding:'6px 12px', background:'var(--blue)', color:'#fff', border:'none', borderRadius:6, cursor:'pointer' } }, subiendoFirmaId===item.id?'Subiendo...':'📎 Subir documento firmado'),
                ),
                isAdmin && item.data?.firmaStatus==='firmado' && h('button', { disabled:busyId===item.id, onClick:()=>darVistoBuenoFinal(item), style:{ fontSize:12, padding:'6px 12px', background:'var(--green)', color:'#fff', border:'none', borderRadius:6, cursor:'pointer' } }, 'Dar visto bueno final'),
                isAdmin && !ESTATUS_FINALES.includes(item.status) && h('button', { disabled:busyId===item.id, onClick:()=>rechazarFirmaConCorreo(item,'rechazado'), style:{ fontSize:12, padding:'6px 12px', background:'transparent', color:'var(--red)', border:'1px solid var(--red)', borderRadius:6, cursor:'pointer' } }, 'Rechazar'),
                isAdmin && !ESTATUS_FINALES.includes(item.status) && h('button', { disabled:busyId===item.id, onClick:()=>rechazarFirmaConCorreo(item,'cambios_solicitados'), style:{ fontSize:12, padding:'6px 12px', background:'transparent', border:'1px solid var(--b2)', borderRadius:6, cursor:'pointer' } }, 'Pedir cambios'),
              ),
              // ── Botones admin genéricos -- ya NO se muestran para
              // firma_documento (reemplazados por la fila específica de
              // arriba) ──
              isAdmin && item.type !== 'firma_documento' && (item.type!=='proyecto_nuevo'||isExclusiveApproverV2(user)) && !['autorizar_participacion','validar_oferta_financiera','aprobar_oferta'].includes(item.type) && !ESTATUS_FINALES.includes(item.status) && h('div', { onClick:e=>e.stopPropagation() },
                h('input', { placeholder:'Comentario (opcional)', value:comentarios[item.id]||'', onChange:e=>setComentarios(p=>({...p,[item.id]:e.target.value})), style:{ fontSize:12, padding:'6px 10px', width:'100%', marginBottom:8, border:'1px solid var(--b2)', borderRadius:6, boxSizing:'border-box' } }),
                h('div', { style:{ display:'flex', gap:8, flexWrap:'wrap' } },
                  h('button', { disabled:busyId===item.id, onClick:()=>accionar(item.id,'aprobado'), style:{ fontSize:12, padding:'6px 12px', background:'var(--green)', color:'#fff', border:'none', borderRadius:6, cursor:'pointer' } }, 'Aprobar'),
                  h('button', { disabled:busyId===item.id, onClick:()=>accionar(item.id,'rechazado'), style:{ fontSize:12, padding:'6px 12px', background:'transparent', color:'var(--red)', border:'1px solid var(--red)', borderRadius:6, cursor:'pointer' } }, 'Rechazar'),
                  h('button', { disabled:busyId===item.id, onClick:()=>accionar(item.id,'cambios_solicitados'), style:{ fontSize:12, padding:'6px 12px', background:'transparent', border:'1px solid var(--b2)', borderRadius:6, cursor:'pointer' } }, 'Pedir cambios'),
                  h('button', { disabled:busyId===item.id, onClick:()=>accionar(item.id,'revisado'), style:{ fontSize:12, padding:'6px 12px', background:'transparent', border:'1px solid var(--b2)', borderRadius:6, cursor:'pointer' } }, 'Marcar revisado'),
                  h('button', { disabled:busyId===item.id, onClick:()=>accionar(item.id,'cerrado'), style:{ fontSize:12, padding:'6px 12px', background:'transparent', border:'1px solid var(--b2)', borderRadius:6, cursor:'pointer' } }, 'Cerrar'),
                ),
              ),
              // ── Responder comentario -- ambos roles, en lo suyo/asignado
              // (empleado) o cualquiera (admin); nunca cambia estatus ──
              h('div', { onClick:e=>e.stopPropagation(), style:{ marginTop: (isAdmin && !ESTATUS_FINALES.includes(item.status)) ? 10 : 0 } },
                h('div', { style:{ display:'flex', gap:8 } },
                  h('input', { placeholder:'Responder / comentar...', value:respuestas[item.id]||'', onChange:e=>setRespuestas(p=>({...p,[item.id]:e.target.value})), style:{ fontSize:12, padding:'6px 10px', flex:1, border:'1px solid var(--b2)', borderRadius:6, boxSizing:'border-box' } }),
                  h('button', { disabled:busyId===item.id || !(respuestas[item.id]||'').trim(), onClick:()=>responder(item.id), style:{ fontSize:12, padding:'6px 14px', background:'var(--bg2)', border:'1px solid var(--b2)', borderRadius:6, cursor:'pointer' } }, 'Responder'),
                ),
              ),
            ),
          );
        })),

    showNueva && h(NuevaPeticionModal, { projects, onClose:()=>setShowNueva(false), onCreated:async ()=>{ setShowNueva(false); await cargar(); } }),
  );
}

// Fase 2G — modal simple para crear una petición nueva. Disponible para
// ambos roles. Envía SIEMPRE vía createInboxItem() -> api/inbox-create.js,
// que valida/sanea todo server-side (nunca se confía en lo que arme este
// formulario).
function NuevaPeticionModal({ projects, onClose, onCreated }) {
  const [projectId, setProjectId] = useState('');
  const [tipo, setTipo] = useState('otro');
  const [prioridad, setPrioridad] = useState('media');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [accion, setAccion] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState('');

  const enviar = async () => {
    if (!titulo.trim()) { setErrorForm('Falta el título.'); return; }
    setEnviando(true);
    setErrorForm('');
    try {
      const proyecto = (projects||[]).find(p=>p.id===projectId);
      await createInboxItem({
        type: tipo,
        title: titulo.trim(),
        message: descripcion.trim() || null,
        project_id: projectId || null,
        data: {
          prioridad,
          ...(accion ? { accionSolicitada: accion } : {}),
          ...(dueDate ? { dueDate } : {}),
          ...(proyecto ? { proyectoNombre: normalizeProjectName(proyecto.name) } : {}),
          source: 'inbox_manual',
        },
      });
      onCreated();
    } catch(e) { setErrorForm('No se pudo crear la petición: ' + e.message); }
    setEnviando(false);
  };

  return h('div', { style:{ position:'fixed', inset:0, background:'rgba(0,0,0,.4)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:16 }, onClick:onClose },
    h('div', { className:'card', style:{ maxWidth:460, width:'100%', maxHeight:'85vh', overflowY:'auto' }, onClick:e=>e.stopPropagation() },
      h('div', { style:{ fontSize:16, fontWeight:500, marginBottom:14 } }, 'Nueva petición'),
      errorForm && h('div', { style:{ color:'var(--red)', fontSize:12, marginBottom:10, padding:'6px 10px', background:'#FCEBEB', borderRadius:6 } }, errorForm),
      h('div', { style:{ display:'flex', flexDirection:'column', gap:10 } },
        h('div', null,
          h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:3 } }, 'Proyecto (opcional)'),
          h('select', { value:projectId, onChange:e=>setProjectId(e.target.value), style:{ fontSize:12, padding:'6px 8px', width:'100%', boxSizing:'border-box' } },
            h('option', { value:'' }, '— Sin proyecto —'),
            // Hotfix -- no se ofrecen proyectos perdidos/cancelados para
            // CREAR una petición nueva (el filtro de búsqueda de arriba,
            // en cambio, sigue listando todos, para poder encontrar
            // peticiones ya existentes de un proyecto que ya se perdió).
            (projects||[]).filter(p=>!esProyectoPerdido(p.status)).map(p => h('option', { key:p.id, value:p.id }, normalizeProjectName(p.name))),
          ),
        ),
        h('div', { style:{ display:'flex', gap:8 } },
          h('div', { style:{ flex:1 } },
            h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:3 } }, 'Tipo'),
            h('select', { value:tipo, onChange:e=>setTipo(e.target.value), style:{ fontSize:12, padding:'6px 8px', width:'100%', boxSizing:'border-box' } },
              INBOX_TIPOS.map(t => h('option', { key:t, value:t }, INBOX_TIPO_LABELS[t])),
            ),
          ),
          h('div', { style:{ flex:1 } },
            h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:3 } }, 'Prioridad'),
            h('select', { value:prioridad, onChange:e=>setPrioridad(e.target.value), style:{ fontSize:12, padding:'6px 8px', width:'100%', boxSizing:'border-box' } },
              INBOX_PRIORIDADES.map(p => h('option', { key:p, value:p }, INBOX_PRIORIDAD_LABELS[p])),
            ),
          ),
        ),
        h('div', null,
          h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:3 } }, 'Título'),
          h('input', { value:titulo, onChange:e=>setTitulo(e.target.value), placeholder:'Ej: Necesito aprobación de precio', style:{ fontSize:13, padding:'7px 9px', width:'100%', boxSizing:'border-box' } }),
        ),
        h('div', null,
          h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:3 } }, 'Descripción / mensaje'),
          h('textarea', { value:descripcion, onChange:e=>setDescripcion(e.target.value), rows:3, style:{ fontSize:13, padding:'7px 9px', width:'100%', boxSizing:'border-box', fontFamily:'inherit', resize:'vertical' } }),
        ),
        h('div', { style:{ display:'flex', gap:8 } },
          h('div', { style:{ flex:1 } },
            h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:3 } }, 'Acción solicitada (opcional)'),
            h('select', { value:accion, onChange:e=>setAccion(e.target.value), style:{ fontSize:12, padding:'6px 8px', width:'100%', boxSizing:'border-box' } },
              h('option', { value:'' }, '—'),
              INBOX_ACCIONES.map(a => h('option', { key:a, value:a }, INBOX_ACCION_LABELS[a])),
            ),
          ),
          h('div', { style:{ flex:1 } },
            h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:3 } }, 'Fecha límite (opcional)'),
            h('input', { type:'date', value:dueDate, onChange:e=>setDueDate(e.target.value), style:{ fontSize:12, padding:'6px 8px', width:'100%', boxSizing:'border-box' } }),
          ),
        ),
      ),
      h('div', { style:{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:16 } },
        h('button', { onClick:onClose, style:{ fontSize:12, padding:'7px 14px', background:'transparent', border:'1px solid var(--b2)', borderRadius:6, cursor:'pointer' } }, 'Cancelar'),
        h('button', { disabled:enviando, onClick:enviar, style:{ fontSize:12, padding:'7px 16px', background:'var(--blue)', color:'#fff', border:'none', borderRadius:6, cursor:'pointer', opacity:enviando?.7:1 } }, enviando?'Enviando...':'Crear petición'),
      ),
    ),
  );
}
