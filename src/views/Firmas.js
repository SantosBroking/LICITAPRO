import {isOcSignerV2,transitionOCV2,OC_LABEL_V2,ocSigningRowsV2,ocReviewRowsV2} from '../lib/oc_v2.js';
// Firmas.js — Buzón del flujo de autorizaciones (5 estados)
import { h, useState, useEffect, useRef } from '../lib/core.js';
import { EmptyState } from '../ui/primitives.js';
import { TODAY } from '../lib/utils.js';
import { getPermissions } from '../lib/permissions.js'; // Fase 1C
import { sb, uploadFileToStorage, abrirArchivo } from '../lib/supabase.js';
import { ESTADO_INFO, aprobar, rechazar, reenviar, subirFirmadoDoc, vistoFinal, devolver,
         avisarFirma, avisarRechazo, avisarVistoFinal, avisarAprobacion } from '../lib/firmas.js';
import { ordenCompraPdfBase64, documentoMembretadoPdfBase64 } from '../lib/pdf_export.js';

const LINK_APP = 'https://licitapro-beta.vercel.app/?view=firmas';

export default function FirmasView({ focusProjectId, projects, companies, user, onUpdateProject, onNav }) {
  const [busyId, setBusyId] = useState(null);
  const [ocBusy,setOcBusy]=useState(null);
  const [genPdfId, setGenPdfId] = useState(null);
  const fileRefs = useRef({});

  const esJefe = getPermissions(user).isAdmin;
  const miEmail = (user?.email||'').toLowerCase();
  const miNombre = user?.name || user?.email || 'Usuario';
  const jefeEmail = 'santiago@brokingroup.com'; // aprobador único

  // Juntar todos los documentos en flujo de todos los proyectos
  const todos = [];
  projects.forEach(p => (p.firmas||[]).forEach(f => { if (f.estatus) todos.push({ ...f, proyecto:p }); }));
  todos.sort((a,b)=>(b.fechaCreacion||'').localeCompare(a.fechaCreacion||''));

  // Buzones según rol
  // Jefe: "Por aprobar" = en_aprobacion + en_visto. Empleado: "Míos" = los que creó. Responsable: "Por firmar" = en_firma asignados a mí.
  const porAprobar = todos.filter(f => f.estatus==='en_aprobacion' || f.estatus==='en_visto');
  const porFirmar  = todos.filter(f => f.estatus==='en_firma' && (f.responsable?.email||'').toLowerCase()===miEmail);
  const mios       = todos.filter(f => (f.creadoPor?.email||'').toLowerCase()===miEmail);

  // Pestaña activa por defecto según rol
  const tabsDisp = [];
  if (esJefe) tabsDisp.push(['aprobar','Por aprobar ('+porAprobar.length+')']);
  tabsDisp.push(['firmar','Por firmar ('+porFirmar.length+')']);
  tabsDisp.push(['mios','Míos ('+mios.length+')']);
  tabsDisp.push(['todos','Todos']);
  const [tab, setTab] = useState(esJefe ? 'aprobar' : 'firmar');
  // Fase mini Firmas/OC: conjunto de correos de admins activos, para
  // validar en doAprobar que el responsable de una OC financiera sea
  // admin -- segunda capa, cubre documentos ya existentes o cualquier vía
  // que no haya pasado por el filtro de Projects.js. null = aún cargando.
  const [adminEmails, setAdminEmails] = useState(null);
  useEffect(() => {
    let cancel = false;
    sb.from('user_profiles').select('email,role').eq('active', true).then(({ data }) => {
      if (!cancel && data) {
        setAdminEmails(new Set(data.filter(u => getPermissions({ role: u.role }).verCostosInternos).map(u => (u.email||'').toLowerCase())));
      }
    });
    return () => { cancel = true; };
  }, []);

  const lista = tab==='aprobar'?porAprobar : tab==='firmar'?porFirmar : tab==='mios'?mios : todos;
  const ocRows=ocSigningRowsV2(projects).sort((a,b)=>Number(b.project.id===focusProjectId)-Number(a.project.id===focusProjectId));
  const reviewRows=esJefe?ocReviewRowsV2(projects):[];
  const cambiarOC=async(project,oc,to,file=null)=>{
    let reason='';if(['borrador','cancelada'].includes(to)){reason=prompt('Motivo para '+OC_LABEL_V2[to]+' '+oc.folio);if(reason===null)return;}
    setOcBusy(oc.id);
    try{
      let signedDocument=null;
      if(to==='confirmada'){
        if(!isOcSignerV2(user)||!file||file.type!=='application/pdf')throw Error('Selecciona el PDF firmado');
        const path='firmas/'+project.id+'/'+oc.id+'/'+crypto.randomUUID()+'.pdf';
        const url=await uploadFileToStorage(path,file);if(!url)throw Error('No se pudo guardar el PDF firmado');
        signedDocument={url,name:file.name,size:file.size};
      }
      const saved=await onUpdateProject(transitionOCV2(project,oc.id,to,user,{reason,signedDocument}));
      if(saved===false)return;
    }catch(e){alert(e.message);}finally{setOcBusy(null);}
  };

  // Helper: actualizar un doc dentro de su proyecto
  const actualizarDoc = (proy, docId, nuevoDoc) => {
    onUpdateProject({ ...proy, firmas:(proy.firmas||[]).map(f=>f.id===docId?nuevoDoc:f) });
  };

  // Genera el PDF del documento (OC o membretado) para adjuntarlo al correo del responsable
  const generarPdfAdjunto = async (d) => {
    try {
      if (d.tipo === 'oc' && d.ocId) {
        const proy = d.proyecto;
        const oc = (proy.ordenesCompra||[]).find(o => o.id === d.ocId);
        if (!oc) return null;
        const cot2 = proy.cotizacion || {};
        const partidas = (oc.partidas||[]).map(op => {
          const orig = (cot2.partidas||[]).find(p=>p.id===op.id) || {};
          return { ...orig, ...op, costoMSMS: op.precioUnit || orig.costoMSMS || 0 };
        });
        const companyObj = (companies||[]).find(c => c.name === proy.company);
        const { base64, filename } = await ordenCompraPdfBase64({
          project: { ...proy, ocProveedor:{ name:oc.proveedor, rfc:oc.proveedorRfc, address:oc.proveedorAddress }, cotizacion:{ ...cot2, agenciaProveedor:oc.proveedor } },
          partidas, condiciones: oc.condiciones||[], folio: oc.folio, companyObj,
        });
        return { base64, filename };
      }
      if (d.tipo === 'documento' && d.docMembretadoId) {
        const empresa = (companies||[]).find(c => c.id === d.empresaId);
        const docM = empresa && (empresa.documentosMembretados||[]).find(x => x.id === d.docMembretadoId);
        if (!empresa || !docM) return null;
        return await documentoMembretadoPdfBase64({ empresa, titulo:docM.titulo, cuerpo:docM.cuerpo, folio:docM.folio });
      }
    } catch(e) { console.warn('No se pudo generar el PDF adjunto:', e); }
    return null;
  };

  // ── Acciones del jefe ──
  const doAprobar = async (d) => {
    // Fase mini Firmas/OC: si es una Orden de Compra, el responsable
    // SIEMPRE debe ser admin -- segunda capa de defensa, cubre documentos
    // ya existentes o cualquier vía que no haya pasado por el filtro de
    // Projects.js. No genera PDF, no llama avisarFirma, no cambia estatus.
    if (d.tipo === 'oc') {
      const respEmail = (d.responsable?.email||'').toLowerCase();
      if (!adminEmails || !adminEmails.has(respEmail)) {
        alert('Esta OC contiene costos internos y solo puede enviarse a un admin. Reasigna el responsable a un admin.');
        return;
      }
    }
    setGenPdfId(d.id);
    const nuevo = aprobar(d, miNombre);
    actualizarDoc(d.proyecto, d.id, nuevo);
    const pdf = await generarPdfAdjunto(d);
    setGenPdfId(null);
    try { await avisarFirma({ doc:nuevo, proyectoNombre:d.proyecto.name, linkApp:LINK_APP, pdfBase64:pdf?.base64, pdfNombre:pdf?.filename }); } catch(e){ console.warn(e); }
    alert(pdf ? '✅ Aprobado. Se notificó a '+(d.responsable?.nombre||d.responsable?.email||'el responsable')+' con el documento adjunto para firmar.'
              : '✅ Aprobado. Se notificó a '+(d.responsable?.nombre||d.responsable?.email||'el responsable')+', pero el PDF no se pudo adjuntar (puede reimprimirlo desde el sistema).');
  };
  const doRechazar = async (d) => {
    const motivo = prompt('Motivo del rechazo (se le enviará al empleado):');
    if (motivo===null) return;
    const nuevo = rechazar(d, miNombre, motivo);
    actualizarDoc(d.proyecto, d.id, nuevo);
    try { await avisarRechazo({ doc:nuevo, proyectoNombre:d.proyecto.name, comentario:motivo }); } catch(e){ console.warn(e); }
    alert('Documento rechazado. Se notificó a '+(d.creadoPor?.nombre||'el empleado')+'.');
  };
  const doVistoFinal = (d) => {
    if (!confirm('¿Dar visto final? El documento quedará cerrado y archivado.')) return;
    actualizarDoc(d.proyecto, d.id, vistoFinal(d, miNombre));
    alert('✅ Visto final dado. Documento completado y archivado en el expediente.');
  };
  const doDevolver = async (d) => {
    const motivo = prompt('¿Por qué lo devuelves? (volverá a estado "en firma"):');
    if (motivo===null) return;
    actualizarDoc(d.proyecto, d.id, devolver(d, miNombre, motivo));
  };

  // ── Acción del responsable ──
  const doSubirFirmado = async (d, file) => {
    if (!file) return;
    setBusyId(d.id);
    try {
      const path = 'firmas/'+d.proyecto.id+'/'+d.id+'-'+file.name;
      const url = await uploadFileToStorage(path, file);
      const nuevo = subirFirmadoDoc(d, { url:url||'', nombre:file.name, size:file.size, tipo:file.type||'' }, miNombre);
      actualizarDoc(d.proyecto, d.id, nuevo);
      try { await avisarVistoFinal({ doc:nuevo, proyectoNombre:d.proyecto.name, jefeEmail, linkApp:LINK_APP }); } catch(e){ console.warn(e); }
      alert('✅ Documento firmado subido. Se notificó al jefe para su visto final.');
    } catch(e) { console.error(e); alert('Error al subir el documento firmado'); }
    setBusyId(null);
  };

  // ── Acción del empleado (reenviar tras rechazo) ──
  const doReenviar = async (d) => {
    const nuevo = reenviar(d, miNombre);
    actualizarDoc(d.proyecto, d.id, nuevo);
    try { await avisarAprobacion({ doc:nuevo, proyectoNombre:d.proyecto.name, jefeEmail, linkApp:LINK_APP }); } catch(e){ console.warn(e); }
    alert('Reenviado a aprobación.');
  };

  const verFirmado = (d) => { if (d.archivoFirmado?.url) abrirArchivo(d.archivoFirmado.url); };
  const quitar = (d) => { if(confirm('¿Eliminar este documento del flujo? No se puede deshacer.')) onUpdateProject({ ...d.proyecto, firmas:(d.proyecto.firmas||[]).filter(f=>f.id!==d.id) }); };

  const iconoTipo = (t) => t==='oc'?'🛒':t==='acta'?'📋':t==='documento'?'📝':'📄';

  return h('div', { className:'main-content' },
    h('h1', { style:{ fontSize:22, fontWeight:600, margin:0 } }, 'Firmas y autorizaciones'),
    h('p', { style:{ fontSize:13, color:'var(--t2)', marginTop:6, marginBottom:20 } },
      esJefe ? 'Aprueba los documentos antes de que salgan y da el visto final cuando estén firmados.' : 'Aquí ves los documentos que debes firmar y el estado de los que creaste.'),

    esJefe&&h('section',{className:'card',style:{marginBottom:16}},
      h('h3',null,'Órdenes de compra por firmar'),
      ocRows.length===0?h('p',null,'No hay OC en Firma.'):ocRows.map(({project,oc})=>h('div',{key:project.id+':'+oc.id,style:{padding:'10px 0',borderBottom:'1px solid var(--b2)'}},
        h('strong',null,oc.folio||oc.id),' · ',project.name,' · ',OC_LABEL_V2[oc.ocStateV2],
        oc.ocStateV2==='firma'&&isOcSignerV2(user)&&h('div',null,h('label',null,'Firmar (cargar PDF firmado) ',h('input',{type:'file',accept:'application/pdf',disabled:ocBusy===oc.id,onChange:e=>{const file=e.target.files[0];e.target.value='';if(file)cambiarOC(project,oc,'confirmada',file);}})),h('button',{disabled:ocBusy===oc.id,onClick:()=>cambiarOC(project,oc,'borrador')},'Devolver a borrador')),
        oc.ocStateV2==='confirmada'&&h('button',{disabled:ocBusy===oc.id,onClick:()=>cambiarOC(project,oc,'en_expediente')},'Archivar en expediente'),
        oc.signedDocumentV2?.url&&h('button',{onClick:()=>abrirArchivo(oc.signedDocumentV2.url)},'Ver firmado'),
        oc.ocStateV2==='firma'&&!isOcSignerV2(user)&&h('span',null,' · Espera firmante autorizado')
      ))),
    esJefe&&h('details',{className:'card',style:{marginBottom:16}},h('summary',null,'Revisión de órdenes por proyecto, proveedor, modelo y monto ('+reviewRows.length+' partidas)'),
      h('p',null,'Solo lectura. Los registros históricos se conservan; ningún importe ni estado se infiere.'),
      h('div',{style:{overflowX:'auto'}},h('table',{style:{width:'100%',fontSize:12}},h('thead',null,h('tr',null,...['Proyecto','Folio','Proveedor','Modelo','Precio capturado','Cantidad','IVA','Estado actual','Sustituida por'].map(k=>h('th',{key:k},k)))),h('tbody',null,reviewRows.map(r=>h('tr',{key:r.projectId+':'+r.ocId+':'+r.line},... [r.project,r.folio,r.provider,r.model,r.price==null?'Sin monto':String(r.price),r.qty??'—',r.basis==='incluye_iva'?'IVA incluido':r.basis==='mas_iva'?'+ IVA':'IVA por confirmar',r.state?OC_LABEL_V2[r.state]:'Por confirmar ('+(r.oldState||'sin etiqueta')+')',r.replacement||'—'].map((x,i)=>h('td',{key:i,style:{padding:5}},x)))))))),
    // Pestañas
    h('div', { style:{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' } },
      tabsDisp.map(([k,label]) =>
        h('button', { key:k, onClick:()=>setTab(k),
          style:{ fontSize:13, padding:'7px 14px', borderRadius:'var(--r)', cursor:'pointer',
            background: tab===k?'var(--t1)':'var(--bg2)', color: tab===k?'#fff':'var(--t2)',
            border:'1px solid '+(tab===k?'var(--t1)':'var(--b2)') } }, label)
      ),
    ),

    lista.length===0
      ? h('div', { className:'card' }, h(EmptyState, { icon:'◭', title:'Nada por aquí', description:'No hay documentos en esta vista.' }))
      : h('div', { style:{ display:'flex', flexDirection:'column', gap:12 } },
          lista.map(d => {
            const info = ESTADO_INFO[d.estatus] || ESTADO_INFO.en_aprobacion;
            const esElFirmado = d.estatus==='en_visto'; // en aprobar, distinguir aprobación inicial vs visto final
            return h('div', { key:d.id, className:'card', style:{ borderLeft:'3px solid '+info.color } },
              h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, flexWrap:'wrap' } },
                h('div', { style:{ flex:1, minWidth:0 } },
                  h('div', { style:{ fontSize:14, fontWeight:600, display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' } },
                    h('span', null, iconoTipo(d.tipo)),
                    h('span', null, d.titulo),
                    d.folio && h('span', { style:{ fontSize:11, fontWeight:400, color:'var(--t3)', fontFamily:'monospace' } }, d.folio),
                  ),
                  h('div', { style:{ fontSize:12, color:'var(--t2)', marginTop:4 } },
                    '📁 ', h('span', { style:{ color:'var(--blue)', cursor:'pointer' }, onClick:()=>onNav&&onNav('project_detail',d.proyecto.id) }, d.proyecto.name),
                  ),
                  h('div', { style:{ fontSize:11, color:'var(--t3)', marginTop:2 } },
                    'Creó: '+(d.creadoPor?.nombre||'—')+' · Firma: '+(d.responsable?.nombre||d.responsable?.email||'—')),
                  d.comentarioRechazo && d.estatus==='rechazado' && h('div', { style:{ fontSize:12, color:'#E24B4A', marginTop:6, padding:'6px 10px', background:'#FBEAEA', borderRadius:6 } }, '❌ '+d.comentarioRechazo),
                ),
                h('span', { style:{ fontSize:11, fontWeight:600, padding:'4px 10px', borderRadius:10, whiteSpace:'nowrap', background:info.color+'22', color:info.color } }, info.icono+' '+info.label),
              ),
              // Acciones según estado y rol
              h('div', { style:{ display:'flex', gap:8, marginTop:14, flexWrap:'wrap', alignItems:'center' } },
                // JEFE aprobando (paso 2)
                esJefe && d.estatus==='en_aprobacion' && h('div', { style:{ display:'flex', gap:8 } },
                  h('button', { className:'bp', disabled:genPdfId===d.id || adminEmails===null, onClick:()=>doAprobar(d) }, adminEmails===null?'Cargando…':(genPdfId===d.id?'Generando PDF...':'✅ Aprobar')),
                  h('button', { onClick:()=>doRechazar(d), disabled:genPdfId===d.id, style:{ fontSize:13, padding:'8px 14px', background:'transparent', border:'1px solid #E24B4A55', borderRadius:'var(--r)', cursor:'pointer', color:'var(--red)' } }, '❌ Rechazar'),
                ),
                // JEFE visto final (paso 4)
                esJefe && d.estatus==='en_visto' && h('div', { style:{ display:'flex', gap:8, flexWrap:'wrap' } },
                  d.archivoFirmado?.url && h('button', { onClick:()=>verFirmado(d), style:{ fontSize:13, padding:'8px 14px', background:'var(--bg2)', border:'1px solid var(--b2)', borderRadius:'var(--r)', cursor:'pointer' } }, '📄 Ver firmado'),
                  h('button', { className:'bp', onClick:()=>doVistoFinal(d) }, '✅ Visto bueno final'),
                  h('button', { onClick:()=>doDevolver(d), style:{ fontSize:13, padding:'8px 14px', background:'transparent', border:'1px solid var(--b2)', borderRadius:'var(--r)', cursor:'pointer', color:'var(--t2)' } }, 'Devolver'),
                ),
                // RESPONSABLE firmando (paso 3)
                d.estatus==='en_firma' && (d.responsable?.email||'').toLowerCase()===miEmail && h('div', null,
                  h('input', { ref:el=>fileRefs.current[d.id]=el, type:'file', accept:'application/pdf,image/*', style:{ display:'none' }, onChange:e=>{ doSubirFirmado(d, e.target.files[0]); e.target.value=''; } }),
                  h('button', { className:'bp', disabled:busyId===d.id, onClick:()=>fileRefs.current[d.id]&&fileRefs.current[d.id].click() }, busyId===d.id?'Subiendo...':'📎 Subir documento firmado'),
                ),
                // EMPLEADO tras rechazo (reenviar)
                d.estatus==='rechazado' && (d.creadoPor?.email||'').toLowerCase()===miEmail && h('button', { className:'bp', onClick:()=>doReenviar(d) }, '↻ Corregido, reenviar a aprobación'),
                // Completado: ver firmado
                d.estatus==='completado' && d.archivoFirmado?.url && h('button', { onClick:()=>verFirmado(d), style:{ fontSize:13, padding:'8px 14px', background:'var(--bg2)', border:'1px solid var(--b2)', borderRadius:'var(--r)', cursor:'pointer' } }, '📄 Ver firmado'),
                // Eliminar (siempre disponible para jefe)
                esJefe && d.tipo!=='oc' && !d.archivoFirmado && h('button', { onClick:()=>quitar(d), style:{ fontSize:12, padding:'8px 12px', background:'transparent', border:'none', cursor:'pointer', color:'var(--red)', marginLeft:'auto' } }, 'Eliminar'),
              ),
              // Historial
              (d.historial||[]).length>1 && h('details', { style:{ marginTop:10 } },
                h('summary', { style:{ fontSize:11, color:'var(--t3)', cursor:'pointer' } }, 'Ver historial'),
                h('div', { style:{ marginTop:8, fontSize:11, color:'var(--t2)' } },
                  (d.historial||[]).map((hh,i) => h('div', { key:i, style:{ padding:'3px 0' } },
                    '• '+hh.fecha+' — '+hh.accion+(hh.por?' por '+hh.por:'')+(hh.comentario?': '+hh.comentario:''))),
                ),
              ),
            );
          })
        )
  );
}
