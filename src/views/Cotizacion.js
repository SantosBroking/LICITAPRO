// Cotizacion.js — Tab de cotización (5 sub-tabs, sin htm)
import { h, useState, useEffect, useMemo, useCallback } from '../lib/core.js';
import { CATALOG_PRODUCTS } from '../lib/catalog.js';
import { buildCatalogOrderMap, sortEquipmentByCatalog } from '../lib/catalog_order.js';
import { calcCotizacion } from '../lib/calc.js';
import { buildCommercialBreakdown, getMissingCommercialCosts, moneyToCentsNumber, validateCommercialBreakdown } from '../lib/commercial_breakdown.js';
import { getPermissions } from '../lib/permissions.js';
import { fmt, pctS, daysOld, TODAY, uid } from '../lib/utils.js';
import { NumInput, StorageImg } from '../ui/primitives.js';
import { sb } from '../lib/supabase.js';

// Construye catálogo en vivo (base + personalizados) para que editar el catálogo
// se refleje inmediatamente en la cotización sin necesidad de re-agregar productos.
function buildLiveCatalog() {
  const custom = window._lpConfig?.customProducts || [];
  const map = {};
  [...CATALOG_PRODUCTS, ...custom].forEach(p => { map[p.id] = p; });
  return map;
}
// Mezcla los datos del catálogo en vivo con la entrada guardada en la cotización.
// Los campos del usuario (costo, cantidades, etc.) se respetan; nombre/cat/vis vienen del catálogo.
function liveEquipo(e) {
  const cat = buildLiveCatalog();
  const live = cat[e.productoId];
  if (!live) return e;
  return { ...e, nombre: live.nom || e.nombre, cat: live.cat || e.cat, vis: live.vis ?? e.vis };
}

// Fase 2A6: 'corrida' y 'unitario' se fusionan en una sola sub-pestaña
// 'finanzas' -- ambos bloques de render (líneas más abajo) ahora
// disparan con el mismo id, uno después del otro, sin tocar ninguna
// fórmula ni cálculo de ninguno de los dos.
const TABS = ['partidas','equipo','servicios','extras','finanzas','agente'];
const TAB_LABELS = { partidas:'1 · Partidas', equipo:'2 · Equipo', servicios:'3 · Servicios', extras:'4 · Retornos y condiciones', finanzas:'5 · Finanzas', agente:'6 · Agente Claude' };
const BASES_RETORNO = ['% sobre venta c/IVA','% sobre venta s/IVA','Monto fijo total','Monto fijo por unidad'];
const BASES_FIANZA  = ['% sobre venta c/IVA','% sobre venta s/IVA','Monto fijo total','Monto fijo por unidad'];
const IVA = 0.16;

export default function CotizacionTab({ project, onUpdate, activeTab, setActiveTab, config, onSaveConfig, user }) {
  const [_localTab, _setLocalTab] = useState(activeTab||'partidas');
  useEffect(()=>{ if(activeTab&&activeTab!==_localTab)_setLocalTab(activeTab); },[activeTab]);
  const tab    = activeTab||_localTab;
  const setTab = useCallback(t=>{ _setLocalTab(t); if(setActiveTab)setActiveTab(t); },[setActiveTab]);

  const [aiMsg, setAiMsg]       = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResp, setAiResp]     = useState('');
  const [showCat, setShowCat]   = useState(false);
  const [catSel, setCatSel]     = useState('01 Imagen');
  const [newProdForm, setNewProdForm] = useState(null);

  const yr = new Date().getFullYear();
  const makeP = (id,activo) => ({id,activo,tipo:'',marca:'',modelo:'',ano:yr,version:'',color:'',cantidad:0,precioLista:0,costoMSMS:0,modoPrecio:'Utilidad deseada $',techo:0,utilidadDeseada:0,utilidadPct:0});

  const cot = useMemo(()=>{
    const c=project.cotizacion||{};
    return {
      version:c.version||'V1', folio:c.folio||'', municipio:c.municipio||'', fechaCotizacion:c.fechaCotizacion||TODAY(), vigenciaDias:c.vigenciaDias||20,
      condicionesComerciales:c.condicionesComerciales||'', agenciaProveedor:c.agenciaProveedor||'',
      vendedor:c.vendedor||'', vendedorCorreo:c.vendedorCorreo||'',
      condicionesLista:c.condicionesLista||[],
      pctIvaSat:c.pctIvaSat!=null?c.pctIvaSat:0.5, pctIvaUtil:c.pctIvaUtil!=null?c.pctIvaUtil:0.5,
      ivaSelectivo:c.ivaSelectivo!==false,
      soloEquipo:c.soloEquipo===true,
      modoEquipo:c.modoEquipo||'margen',
      margenEquipo:c.margenEquipo!=null?c.margenEquipo:0.30,
      montoGanar:c.montoGanar!=null?c.montoGanar:0,
      desgloseComercial:c.desgloseComercial||{version:1,enabled:false,vehiclePricesByPartCents:{},allocation:null},
      partidas:c.partidas||[makeP('P1',true),makeP('P2',false),makeP('P3',false),makeP('P4',false),makeP('P5',false)],
      equipo:c.equipo||[], servicios:c.servicios||[], retornos:c.retornos||[], fianzas:c.fianzas||[],
    };
  },[project.cotizacion]);

  const calc = useMemo(()=>calcCotizacion(cot),[cot]);

  const updCot = newCot => {
    const calcN=calcCotizacion(newCot);
    onUpdate({...project, cotizacion:newCot, montoEstimado:Math.round(calcN.ventaTotal)||project.montoEstimado});
  };
  const syncCommercialPriceForPart = (baseCot, partId, pricePesos) => {
    const cfg = baseCot.desgloseComercial || { version:1, enabled:false, vehiclePricesByPartCents:{}, allocation:null };
    let cents = 0;
    try { cents = moneyToCentsNumber(pricePesos || 0); } catch(_e) { cents = 0; }
    return {
      ...baseCot,
      desgloseComercial:{
        ...cfg,
        version:1,
        vehiclePricesByPartCents:{ ...(cfg.vehiclePricesByPartCents||{}), [partId]:cents },
        // Cambiar partida/precio invalida siempre el reparto anterior.
        allocation:null,
      },
    };
  };

  const updPartida = (id,k,v) => {
    const current = cot.partidas.find(p=>p.id===id);
    let nextCot = { ...cot, partidas:cot.partidas.map(p=>p.id===id?{...p,[k]:v}:p) };

    // Al activar una partida, su precio comercial arranca desde SU P.U. lista,
    // nunca desde el valor guardado por una partida anterior.
    if (k==='activo') {
      nextCot = {
        ...nextCot,
        desgloseComercial:{
          ...(nextCot.desgloseComercial||{version:1,enabled:false,vehiclePricesByPartCents:{}}),
          allocation:null,
        },
      };
      if (v===true && current) nextCot = syncCommercialPriceForPart(nextCot, id, current.precioLista||0);
    }

    // Si cambia el P.U. lista de una partida activa, sincronizar también el
    // precio comercial base. Después el usuario puede volver a editarlo manualmente.
    if (k==='precioLista' && current?.activo) {
      nextCot = syncCommercialPriceForPart(nextCot, id, v);
    }

    updCot(nextCot);
  };

  const selectVehiculo = (pid, veh) => {
    const current = cot.partidas.find(p=>p.id===pid);
    let nextPrice = current?.precioLista || 0;
    if (veh && !(nextPrice>0)) nextPrice = veh.price || 0;
    let nextCot = {...cot,partidas:cot.partidas.map(p=>p.id!==pid?p:{...p,
      vehiculoId:veh?veh.id:null, foto:veh?veh.photo||'':'',
      tipo:veh?veh.v_tipo||p.tipo:'', marca:veh?veh.v_marca||'':'',
      modelo:veh?veh.v_modelo||'':'', version:veh?veh.v_version||'':'', ano:veh?Number(veh.v_ano)||p.ano:p.ano,
      // Jala el precio base del catálogo como precio de lista (solo si la partida no tiene uno ya)
      precioLista: nextPrice,
    })};
    if (current?.activo) nextCot = syncCommercialPriceForPart(nextCot, pid, nextPrice);
    updCot(nextCot);
  };
  const catalogVehiculos = [...CATALOG_PRODUCTS, ...(window._lpConfig?.customProducts||[])].filter(x=>x.esVehiculo);
  const updEquipo  = (eid,k,v) => updCot({...cot,equipo:cot.equipo.map(e=>e.id===eid?{...e,[k]:v}:e)});
  const updCnts = (eid,pi,v) => updCot({...cot,equipo:cot.equipo.map(e=>{ if(e.id!==eid)return e; const cnts=[...(e.cnts||new Array(cot.partidas.length).fill(0))];cnts[pi]=Number(v)||0;return{...e,cnts}; })});
  const setAllCnts = (eid, val) => updCot({...cot, equipo:cot.equipo.map(e=>{ if(e.id!==eid)return e; const cnts=[...(e.cnts||new Array(cot.partidas.length).fill(0))]; cot.partidas.filter(p=>p.activo).forEach(p=>{ const pi=parseInt(p.id.replace('P',''))-1; if(pi>=0&&pi<cnts.length) cnts[pi]=val; }); return{...e,cnts}; })});

  const addPartida = () => {
    const nums = cot.partidas.map(p=>parseInt(p.id.replace('P',''))).filter(n=>!isNaN(n));
    const next = nums.length ? Math.max(...nums)+1 : cot.partidas.length+1;
    const newPart = makeP('P'+next, false);
    const newEquipo = cot.equipo.map(e=>({...e, cnts:[...(e.cnts||new Array(cot.partidas.length).fill(0)),0]}));
    updCot({...cot, partidas:[...cot.partidas,newPart], equipo:newEquipo});
  };

  const removeLastPartida = () => {
    if (cot.partidas.length <= 1) { alert('Debe haber al menos una partida.'); return; }
    const last = cot.partidas[cot.partidas.length-1];
    if (last.activo && last.cantidad>0) { alert('Desactiva la última partida antes de eliminarla.'); return; }
    const idx = cot.partidas.length-1;
    const newEquipo = cot.equipo.map(e=>({...e, cnts:(e.cnts||[]).slice(0,idx)}));
    updCot({...cot, partidas:cot.partidas.slice(0,-1), equipo:newEquipo});
  };
  const addEquipo = prod => {
    if(cot.equipo.some(e=>e.productoId===prod.id))return;
    updCot({...cot,equipo:[...cot.equipo,{id:uid('EQ'),productoId:prod.id,nombre:prod.nom,cat:prod.cat,marca:prod.marca||'',modelo:prod.modelo||'',unidad:'pz',usar:true,vis:prod.vis,costoConIVA:prod.price||0,llevaIVA:prod.cat!=='08 Mano de obra',cnts:new Array(cot.partidas.length).fill(0),est:'Estimado',fechaCosto:TODAY(),notas:''}]});
  };
  const removeEquipo  = eid => updCot({...cot,equipo:cot.equipo.filter(e=>e.id!==eid)});
  // Fase 3G — Servicios formales (instalación/mantenimiento/
  // configuración/capacitación/etc.), independientes de equipo/vehículo.
  // Mismo patrón exacto que equipo: addX/updX/removeX + updCot().
  const addServicio = () => updCot({...cot, servicios:[...(cot.servicios||[]), {
    id:uid('SRV'), tipo:'servicio', nombre:'', descripcion:'', unidad:'servicio', cantidad:1,
    costoUnitario:0, precioUnitario:0, proveedor:'', llevaIVA:true, notas:'', usar:true, origen:'servicio_manual',
  }]});
  const updServicio = (sid,k,v) => updCot({...cot, servicios:(cot.servicios||[]).map(s=>s.id===sid?{...s,[k]:v}:s)});
  const removeServicio = sid => updCot({...cot, servicios:(cot.servicios||[]).filter(s=>s.id!==sid)});
  const addRetorno    = ()  => updCot({...cot,retornos:[...cot.retornos,{id:uid('RET'),nombre:'Retorno',base:'% sobre venta c/IVA',valor:0,activo:true,llevaIVA:false}]});
  const updRetorno    = (id,k,v) => updCot({...cot,retornos:cot.retornos.map(r=>r.id===id?{...r,[k]:v}:r)});
  const removeRetorno = id  => updCot({...cot,retornos:cot.retornos.filter(r=>r.id!==id)});
  const addCondicion    = (titulo,texto) => updCot({...cot,condicionesLista:[...(cot.condicionesLista||[]),{id:uid('COND'),titulo:titulo||'',texto:texto||''}]});
  const updCondicion    = (id,k,v) => updCot({...cot,condicionesLista:(cot.condicionesLista||[]).map(c=>c.id===id?{...c,[k]:v}:c)});
  const removeCondicion = id => updCot({...cot,condicionesLista:(cot.condicionesLista||[]).filter(c=>c.id!==id)});
  const moverCondicion  = (id,dir) => { const l=[...(cot.condicionesLista||[])]; const i=l.findIndex(c=>c.id===id); const j=i+dir; if(i<0||j<0||j>=l.length)return; [l[i],l[j]]=[l[j],l[i]]; updCot({...cot,condicionesLista:l}); };
  const addFianza     = ()  => updCot({...cot,fianzas:[...cot.fianzas,{id:uid('FZ'),nombre:'Fianza de cumplimiento',base:'% sobre venta c/IVA',valor:0,activo:true,llevaIVA:false}]});
  const updFianza     = (id,k,v) => updCot({...cot,fianzas:cot.fianzas.map(f=>f.id===id?{...f,[k]:v}:f)});
  const removeFianza  = id  => updCot({...cot,fianzas:cot.fianzas.filter(f=>f.id!==id)});

  const askAgent = async () => {
    if(!aiMsg.trim())return; setAiLoading(true); setAiResp('');
    try {
      // Fase 0E: llamada via /api/ai-proxy, ya no directo a Anthropic.
      // Modelo unificado a claude-sonnet-4-6 (antes claude-sonnet-4-20250514).
      // El texto del prompt/system es idéntico al original.
      const { data: { session } } = await sb.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Sesión no válida. Vuelve a iniciar sesión.');
      const system = `Eres el asistente de cotización de la empresa, especializado en patrullas y vehículos equipados para seguridad pública en México. Responde en español de forma concisa.\nProyecto: "${project.name}" — Cliente: ${project.dependencia||'sin definir'}\nPartidas: ${cot.partidas.filter(p=>p.activo&&p.cantidad>0).map(p=>`${p.id}: ${p.cantidad} ${p.tipo} ${p.marca} ${p.modelo}`).join(' | ')||'ninguna'}\nVenta: ${fmt(calc.ventaTotal)} | Margen bruto: ${pctS(calc.margen)} | Utilidad NETA: ${fmt(calc.utilNeta)}`;
      const r=await fetch('/api/ai-proxy',{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},body:JSON.stringify({model:'claude-sonnet-4-6',maxTokens:800,system,messages:[{role:'user',content:aiMsg}],tipo:'chat'})});
      const result=await r.json().catch(()=>({}));
      if(!r.ok || !result.ok){ setAiResp('Error: '+(result.error||('HTTP '+r.status))); setAiLoading(false); return; }
      setAiResp(result.data.content?.[0]?.text||'Sin respuesta');
    } catch(e){ setAiResp('Error: '+e.message); }
    setAiLoading(false);
  };

  // Catálogo completo: base + personalizados del config (sin vehículos, sin ocultos)
  const hiddenProds = window._lpConfig?.hiddenProducts || [];
  const customProds = (window._lpConfig?.customProducts || []).filter(x => !x.esVehiculo);
  const overrides = {};
  customProds.forEach(p => { if (CATALOG_PRODUCTS.find(x=>x.id===p.id)) overrides[p.id]=p; });
  const allCatalog = [
    ...CATALOG_PRODUCTS.filter(p=>!hiddenProds.includes(p.id)).map(p=>overrides[p.id]||p),
    ...customProds.filter(p=>!CATALOG_PRODUCTS.find(x=>x.id===p.id) && !p.esVehiculo),
  ];
  // Orden canónico: posición exacta en catalog.js; productos personalizados
  // nuevos continúan después en el orden del catálogo personalizado.
  // No se modifica el arreglo guardado en la cotización: solo presentación.
  const catalogOrderMap = buildCatalogOrderMap(CATALOG_PRODUCTS, customProds);
  const orderedEquipment = sortEquipmentByCatalog(cot.equipo, catalogOrderMap);
  const equipmentDisplayIndex = new Map(orderedEquipment.map((e,i)=>[e.id,i]));
  const orderedCommercialLines = [...(cot.desgloseComercial?.allocation?.lines||[])].sort((a,b)=>{
    if (a.sourceType !== b.sourceType) return a.sourceType === 'equipment' ? -1 : 1;
    if (a.sourceType === 'equipment') {
      return (equipmentDisplayIndex.get(a.sourceId) ?? Number.MAX_SAFE_INTEGER)
        - (equipmentDisplayIndex.get(b.sourceId) ?? Number.MAX_SAFE_INTEGER);
    }
    return String(a.name||'').localeCompare(String(b.name||''),'es',{numeric:true,sensitivity:'base'});
  });
  const cats   = [...new Set(allCatalog.map(p=>p.cat))];
  const tabIdx = TABS.indexOf(tab);
  const goNext = ()=>{ if(tabIdx<TABS.length-1)setTab(TABS[tabIdx+1]); };
  const goPrev = ()=>{ if(tabIdx>0)setTab(TABS[tabIdx-1]); };

  const NavButtons = () => h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:20, paddingTop:14, borderTop:'.5px solid var(--b3)' } },
    h('button', { onClick:goPrev, style:{ opacity:tabIdx===0?.3:1, pointerEvents:tabIdx===0?'none':'auto' } }, '← Anterior'),
    h('span', { style:{ fontSize:11, color:'var(--t3)' } }, tabIdx+1,' / ',TABS.length),
    tabIdx<TABS.length-1
      ? h('button', { className:'bp', onClick:goNext }, 'Siguiente →')
      : h('span', { style:{ fontSize:12, color:'var(--green)', fontWeight:500 } }, '✓ Cotización completa'),
  );

  const kpis = [
    { label:'Venta c/IVA', val:fmt(calc.ventaTotal), color:'var(--blue)' },
    { label:'Utilidad bruta', val:fmt(calc.utilBruta), color:calc.utilBruta>0?'var(--green)':'var(--red)' },
    { label:'Utilidad NETA', val:fmt(calc.utilNeta), color:calc.utilNeta>0?'var(--green)':'var(--red)' },
    { label:'Margen bruto', val:pctS(calc.margen), color:calc.margen>=.2?'var(--green)':calc.margen>=.1?'var(--amber)':'var(--red)' },
    { label:'Margen neto', val:pctS(calc.margenNeto), color:calc.margenNeto>=.2?'var(--green)':calc.margenNeto>=.1?'var(--amber)':'var(--red)' },
  ];

  const activeParts = cot.partidas.filter(p=>p.activo&&p.cantidad>0);

  // Desglose comercial: configuración por cotización. Los importes guardados
  // son exclusivamente COMERCIALES; la base de costos nunca se persiste aquí.
  const commercialCfg = cot.desgloseComercial || { version:1, enabled:false, vehiclePricesByPartCents:{}, allocation:null };
  const canEditCommercial = getPermissions(user).editarDesgloseComercial;
  const missingCommercialCosts = useMemo(()=>getMissingCommercialCosts(cot), [cot]);
  const commercialDraft = useMemo(
    ()=>buildCommercialBreakdown(cot, calc.ventaTotal, commercialCfg.vehiclePricesByPartCents || {}),
    [cot, calc.ventaTotal, commercialCfg.vehiclePricesByPartCents]
  );
  const commercialValidation = useMemo(
    ()=>validateCommercialBreakdown(cot, calc.ventaTotal),
    [cot, calc.ventaTotal]
  );

  const setCommercialEnabled = enabled => {
    if (!canEditCommercial) return;
    updCot({ ...cot, desgloseComercial:{ ...commercialCfg, version:1, enabled:!!enabled } });
  };
  const setVehicleCommercialPrice = (partId, pesos) => {
    if (!canEditCommercial) return;
    let cents = 0;
    try { cents = pesos==='' ? 0 : moneyToCentsNumber(pesos); }
    catch(e) { return; }
    updCot({
      ...cot,
      desgloseComercial:{
        ...commercialCfg,
        version:1,
        vehiclePricesByPartCents:{ ...(commercialCfg.vehiclePricesByPartCents||{}), [partId]:cents },
        allocation:null, // cualquier cambio de precio exige recalcular explícitamente
      },
    });
  };
  const recalcCommercialBreakdown = () => {
    if (!canEditCommercial) return;
    const r = buildCommercialBreakdown(cot, calc.ventaTotal, commercialCfg.vehiclePricesByPartCents || {});
    if (!r.ok) {
      alert('No se puede calcular el desglose comercial:\n\n' + r.errors.join('\n'));
      return;
    }
    updCot({
      ...cot,
      desgloseComercial:{
        version:1,
        enabled:commercialCfg.enabled===true,
        vehiclePricesByPartCents:{ ...(commercialCfg.vehiclePricesByPartCents||{}) },
        allocation:r.allocation,
      },
    });
  };
  const moneyFromCents = cents => fmt((Number(cents)||0)/100);

  return h('div', null,
    // KPIs
    h('div', { className:'kpi-strip', style:{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:8, marginBottom:14 } },
      kpis.map(k=>h('div', { key:k.label, className:'metric' },
        h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, k.label),
        h('div', { style:{ fontSize:14, fontWeight:500, color:k.color } }, k.val),
      ))
    ),
    // Sub-tabs
    h('div', { style:{ display:'flex', gap:2, marginBottom:14, borderBottom:'.5px solid var(--b3)', overflowX:'auto', flexWrap:'nowrap' } },
      TABS.map(t=>h('button', { key:t, className:'tab'+(tab===t?' active':''), onClick:()=>setTab(t), style:{ flexShrink:0, whiteSpace:'nowrap' } }, TAB_LABELS[t]))
    ),

    // ══ 1. PARTIDAS ══
    tab==='partidas' && h('div', null,
      h('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 } },
        h('div', null, h('div', { style:{ fontSize:11, color:'var(--t2)', marginBottom:3 } }, 'Folio'), h('div', { style:{ display:'flex', gap:4 } },
          h('input', { value:cot.folio||'', onChange:e=>updCot({...cot,folio:e.target.value}), style:{ fontSize:12, flex:1 } }),
          h('button', { onClick:()=>{ const y=new Date().getFullYear(); const n=String(Math.floor(Math.random()*9000)+1000); updCot({...cot,folio:'COT-'+y+'-'+n}); }, title:'Generar folio', style:{ fontSize:11, padding:'0 10px', border:'1px solid var(--b2)', borderRadius:6, background:'var(--bg2)', cursor:'pointer', whiteSpace:'nowrap' } }, '⚙'),
        )),
        h('div', null, h('div', { style:{ fontSize:11, color:'var(--t2)', marginBottom:3 } }, 'Agencia / Proveedor'), h('input', { value:cot.agenciaProveedor||'', onChange:e=>updCot({...cot,agenciaProveedor:e.target.value}), style:{ fontSize:12 }, placeholder:'Ej: Grupo Surman' })),
        h('div', { style:{ gridColumn:'1/-1' } }, h('div', { style:{ fontSize:11, color:'var(--t2)', marginBottom:3 } }, 'Municipio / Destinatario (aparece en el PDF como «Para»)'), h('input', { value:cot.municipio||'', onChange:e=>updCot({...cot,municipio:e.target.value}), style:{ fontSize:12 }, placeholder:'Ej: Tultitlán, Estado de México' })),
        h('div', null, h('div', { style:{ fontSize:11, color:'var(--t2)', marginBottom:3 } }, 'Vendedor'), h('input', { value:cot.vendedor||'', onChange:e=>updCot({...cot,vendedor:e.target.value}), style:{ fontSize:12 }, placeholder:'Nombre del ejecutivo' })),
        h('div', null, h('div', { style:{ fontSize:11, color:'var(--t2)', marginBottom:3 } }, 'Correo del vendedor'), h('input', { value:cot.vendedorCorreo||'', onChange:e=>updCot({...cot,vendedorCorreo:e.target.value}), style:{ fontSize:12 }, placeholder:'vendedor@empresa.com' })),
      ),
      h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 } },
        h('div', { style:{ fontSize:12, color:'var(--t2)', background:'var(--bg2)', padding:'8px 12px', borderRadius:'var(--r)', flex:1 } }, 'Una ', h('strong', null, 'partida'), ' = grupo de vehículos con el mismo equipamiento.'),
        h('div', { style:{ display:'flex', gap:6, marginLeft:10 } },
          h('button', { onClick:addPartida, style:{ fontSize:12, padding:'6px 14px', borderRadius:'var(--r)', border:'1px solid var(--blue)', color:'var(--blue)', background:'var(--bg1)', cursor:'pointer', fontWeight:500 } }, '+ Partida'),
          cot.partidas.length > 1 && h('button', { onClick:removeLastPartida, style:{ fontSize:12, padding:'6px 14px', borderRadius:'var(--r)', border:'1px solid var(--b2)', color:'var(--t2)', background:'var(--bg1)', cursor:'pointer' } }, '− Última'),
        ),
      ),
      cot.partidas.map(p=>h('div', { key:p.id, className:'card', style:{ marginBottom:8, borderLeft:p.activo?'3px solid var(--blue)':'3px solid transparent', opacity:p.activo?1:.5 } },
        h('div', { style:{ display:'flex', alignItems:'center', gap:10, marginBottom:p.activo?12:0 } },
          h('input', { type:'checkbox', checked:p.activo, onChange:e=>updPartida(p.id,'activo',e.target.checked), style:{ width:15, height:15, cursor:'pointer', accentColor:'var(--blue)' } }),
          (() => {
            const vehFoto = p.foto || (window._lpConfig?.customProducts||[]).find(x=>x.id===p.vehiculoId)?.photo || '';
            if (vehFoto) return h(StorageImg, { src:vehFoto, style:{ width:36, height:28, objectFit:'contain', borderRadius:4, flexShrink:0 } });
            if (p.vehiculoId) return h('span', { style:{ fontSize:10, color:'var(--amber)', padding:'2px 6px', background:'#FEF3C7', borderRadius:4 } }, '⚠ sin foto');
            return h('span', { style:{ fontSize:10, color:'var(--t3)', padding:'2px 6px', background:'var(--bg2)', borderRadius:4 } }, '🚗 sin seleccionar');
          })(),
          h('span', { style:{ fontWeight:600, fontSize:14, color:p.activo?'var(--blue)':'var(--t3)' } }, p.id),
          p.activo&&p.cantidad>0&&p.tipo && h('span', { style:{ fontSize:12, color:'var(--t2)' } }, p.cantidad,' × ',p.tipo,' ',p.marca,' ',p.modelo),
          !p.activo && h('span', { style:{ fontSize:12, color:'var(--t3)' } }, 'Inactiva'),
        ),
        p.activo && h('div', null,
          catalogVehiculos.length > 0 && h('div', { style:{ marginBottom:12 } },
            h('div', { style:{ fontSize:10, color:'var(--t2)', fontWeight:600, marginBottom:6 } }, 'Modelo de vehículo (catálogo)'),
            h('div', { style:{ display:'flex', gap:8, overflowX:'auto', paddingBottom:4 } },
              catalogVehiculos.map(veh => {
                const sel = p.vehiculoId === veh.id;
                return h('div', { key:veh.id, onClick:()=>selectVehiculo(p.id, sel?null:veh),
                  style:{ flexShrink:0, width:90, cursor:'pointer', borderRadius:10, border:'2px solid '+(sel?'var(--blue)':'var(--b2)'),
                    background:sel?'var(--blue-bg)':'var(--bg1)', padding:6, textAlign:'center', transition:'all .15s' } },
                  veh.photo
                    ? h(StorageImg, { src:veh.photo, style:{ width:56, height:44, objectFit:'contain', borderRadius:6, display:'block', margin:'0 auto 4px' } })
                    : h('div', { style:{ width:56, height:44, display:'flex', alignItems:'center', justifyContent:'center', fontSize:24, margin:'0 auto 4px' } }, '🚗'),
                  h('div', { style:{ fontSize:9, fontWeight:sel?600:400, color:sel?'var(--blue)':'var(--t1)', lineHeight:1.2, wordBreak:'break-word' } },
                    veh.nom || (veh.v_marca+' '+veh.v_modelo)),
                );
              }),
              h('div', { onClick:()=>selectVehiculo(p.id,null),
                style:{ flexShrink:0, width:64, cursor:'pointer', borderRadius:10, border:'1px dashed var(--b2)',
                  background:'transparent', padding:6, textAlign:'center', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:4 } },
                h('div', { style:{ fontSize:18, color:'var(--t3)' } }, '✏'),
                h('div', { style:{ fontSize:9, color:'var(--t3)' } }, 'Manual'),
              ),
            ),
          ),
          h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(110px, 1fr))', gap:8, marginBottom:8 } },
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Tipo de vehículo'),
              h('select', { value:p.tipo||'', onChange:e=>updPartida(p.id,'tipo',e.target.value), style:{ fontSize:12, padding:'5px 7px' } },
                h('option', { value:'' }, '— Seleccionar —'),
                ['Pickup patrulla','Sedán patrulla','SUV patrulla','SUV mando','Pickup especial','Sedan administrativo','Furgoneta','Motocicleta','Otro'].map(o=>h('option',{key:o},o))
              )
            ),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Marca'), h('input', { value:p.marca||'', onChange:e=>updPartida(p.id,'marca',e.target.value), style:{ fontSize:12 }, placeholder:'Ford' })),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Modelo'), h('input', { value:p.modelo||'', onChange:e=>updPartida(p.id,'modelo',e.target.value), style:{ fontSize:12 } })),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Año'), h('input', { type:'number', value:p.ano||'', onChange:e=>updPartida(p.id,'ano',Number(e.target.value)), style:{ fontSize:12 } })),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Versión'), h('input', { value:p.version||'', onChange:e=>updPartida(p.id,'version',e.target.value), style:{ fontSize:12 } })),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Color'), h('input', { value:p.color||'', onChange:e=>updPartida(p.id,'color',e.target.value), style:{ fontSize:12 }, placeholder:'Ej: Blanco' })),
          ),
          h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(120px, 1fr))', gap:8 } },
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Cantidad'), h(NumInput, { value:p.cantidad, onChange:v=>updPartida(p.id,'cantidad',v), style:{ fontSize:13, padding:'6px 8px', fontWeight:500 } })),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'P.U lista c/IVA ($)'), h(NumInput, { value:p.precioLista||0, onChange:v=>updPartida(p.id,'precioLista',v), style:{ fontSize:13, padding:'6px 8px' } })),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'C.U interno / flotilla c/IVA ($)'),
              h(NumInput, { value:p.costoMSMS, onChange:v=>updPartida(p.id,'costoMSMS',v), style:{ fontSize:13, padding:'6px 8px' } }),
              (p.precioLista>0 && p.costoMSMS>0 && p.precioLista>p.costoMSMS) && h('div', { style:{ fontSize:10, color:'#1D9E75', marginTop:2 } }, 'Ahorro vs lista: ',fmt(p.precioLista-p.costoMSMS),' (',Math.round((1-p.costoMSMS/p.precioLista)*100),'%)'),
            ),
            h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Modo de precio'),
              h('select', { value:p.modoPrecio||'Utilidad deseada $', onChange:e=>updPartida(p.id,'modoPrecio',e.target.value), style:{ fontSize:11, padding:'6px 5px' } },
                ['Utilidad deseada $','Utilidad deseada %','Techo presupuestal'].map(o=>h('option',{key:o},o))
              )
            ),
            h('div', null,
              h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, p.modoPrecio==='Techo presupuestal'?'Techo TOTAL partida c/IVA ($)':p.modoPrecio==='Utilidad deseada %'?'Utilidad sobre costo s/IVA (%)':'Utilidad s/IVA ($)'),
              h(NumInput, {
                value:p.modoPrecio==='Utilidad deseada %'?Math.round((p.utilidadPct||0)*100):p.modoPrecio==='Techo presupuestal'?(p.techo||0):(p.utilidadDeseada||0),
                onChange:v=>{ if(p.modoPrecio==='Utilidad deseada %')updPartida(p.id,'utilidadPct',v/100); else if(p.modoPrecio==='Techo presupuestal')updPartida(p.id,'techo',v); else updPartida(p.id,'utilidadDeseada',v); },
                style:{ fontSize:13, padding:'6px 8px' },
              })
            ),
          ),
        ),
      )),
      h(NavButtons),
    ),

    // ══ 2. EQUIPO ══
    tab==='equipo' && h('div', null,
      // Panel: cotización de solo equipamiento
      h('div', { className:'card', style:{ marginBottom:12, borderLeft:'3px solid '+(cot.soloEquipo?'#9B7EDE':'var(--b2)') } },
        h('label', { style:{ display:'flex', alignItems:'center', gap:10, cursor:'pointer' } },
          h('input', { type:'checkbox', checked:cot.soloEquipo, onChange:e=>updCot({...cot, soloEquipo:e.target.checked}), style:{ width:18, height:18, cursor:'pointer' } }),
          h('div', null,
            h('div', { style:{ fontSize:13, fontWeight:600 } }, 'Cotización de solo equipamiento'),
            h('div', { style:{ fontSize:11, color:'var(--t2)' } }, 'Para clientes que ya tienen el vehículo. Solo se cotiza el equipo con un margen deseado.'),
          ),
        ),
        cot.soloEquipo && h('div', { style:{ marginTop:14, paddingTop:14, borderTop:'.5px solid var(--b3)' } },
          // Selector de modo
          h('div', { style:{ display:'flex', gap:8, marginBottom:12 } },
            [['margen','Por margen %'],['monto','Por precio total $']].map(([k,label])=>
              h('button', { key:k, onClick:()=>updCot({...cot, modoEquipo:k}),
                style:{ fontSize:12, padding:'6px 12px', borderRadius:'var(--r)', cursor:'pointer',
                  background:(cot.modoEquipo||'margen')===k?'#9B7EDE':'var(--bg2)', color:(cot.modoEquipo||'margen')===k?'#fff':'var(--t2)',
                  border:'1px solid '+((cot.modoEquipo||'margen')===k?'#9B7EDE':'var(--b2)') } }, label)
            ),
          ),
          (cot.modoEquipo||'margen')==='margen'
            ? h('div', { style:{ display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' } },
                h('div', null,
                  h('div', { style:{ fontSize:11, color:'var(--t2)', marginBottom:3 } }, 'Margen deseado general (%)'),
                  h(NumInput, { value:Math.round((cot.margenEquipo||0)*100), onChange:v=>updCot({...cot, margenEquipo:v/100}), style:{ fontSize:13, width:100 } }),
                ),
                h('div', { style:{ fontSize:11, color:'var(--t3)', flex:1, minWidth:180 } }, 'Se aplica a todo el equipo. Puedes ajustar piezas puntuales en su renglón. Precio = costo × (1 + margen).'),
              )
            : (() => {
                // Total de unidades activas (para mostrar precio por unidad)
                const totalUnids = (cot.partidas||[]).filter(p=>p.activo&&p.cantidad>0).reduce((s,p)=>s+(p.cantidad||0),0);
                const porUnidad = totalUnids>0 ? (cot.montoGanar||0)/totalUnids : 0;
                return h('div', null,
                  h('div', { style:{ display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' } },
                    h('div', null,
                      h('div', { style:{ fontSize:11, color:'var(--t2)', marginBottom:3 } }, 'Precio de venta total ($ s/IVA)'),
                      h(NumInput, { value:cot.montoGanar||0, onChange:v=>updCot({...cot, montoGanar:v}), style:{ fontSize:13, width:140 } }),
                    ),
                    h('div', { style:{ fontSize:11, color:'var(--t3)', flex:1, minWidth:180 } }, 'El monto que pones ES el precio de venta total. Los costos no se suman. Se reparte en partes iguales entre las unidades.'),
                  ),
                  h('div', { style:{ marginTop:12, padding:'10px 12px', background:'#F1ECF9', borderRadius:8, fontSize:12, color:'#4A2A7A', display:'flex', gap:20, flexWrap:'wrap' } },
                    h('span', null, 'Venta total s/IVA: ', h('strong', null, fmt(cot.montoGanar||0))),
                    totalUnids>0 && h('span', null, 'Por unidad (', totalUnids, '): ', h('strong', null, fmt(porUnidad))),
                  ),
                );
              })(),
        ),
      ),
      h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 } },
        h('div', { style:{ fontSize:12, color:'var(--t2)' } }, cot.soloEquipo?'Precio de venta calculado automáticamente':'Cantidades = por unidad del vehículo'),
        h('button', { onClick:()=>setShowCat(!showCat), style:{ fontSize:12, color:'var(--blue)', border:'.5px solid var(--blue)44', padding:'5px 12px' } }, showCat?'Ocultar catálogo':'+ Del catálogo'),
      ),
      showCat && h('div', { className:'card', style:{ marginBottom:12 } },
        h('div', { style:{ fontSize:13, fontWeight:500, marginBottom:8 } }, 'Catálogo — clic en + para agregar'),
        // Pestañas de categoría + botón Nuevo en la categoría activa
        h('div', { style:{ display:'flex', gap:5, flexWrap:'wrap', marginBottom:8, alignItems:'center' } },
          cats.map(c=>h('button',{key:c,style:{fontSize:11,padding:'4px 10px',background:catSel===c?'var(--t1)':'transparent',color:catSel===c?'var(--bg1)':'var(--t2)',border:'.5px solid var(--b2)',borderRadius:'var(--r)'},onClick:()=>{setCatSel(c);setNewProdForm(null);}},c)),
          h('button', {
            style:{ fontSize:11, padding:'4px 12px', color:'var(--blue)', border:'.5px solid var(--blue)', borderRadius:'var(--r)', marginLeft:4 },
            onClick:()=>setNewProdForm(newProdForm?null:{ nom:'', sub:'', price:0, cat:catSel }),
          }, newProdForm?'✕ Cancelar':'+ Nuevo en '+catSel),
        ),
        // Mini-formulario inline para producto nuevo
        newProdForm && h('div', { style:{ background:'var(--bg2)', border:'.5px solid var(--blue)44', borderRadius:'var(--r)', padding:'12px 14px', marginBottom:10 } },
          h('div', { style:{ fontSize:12, fontWeight:500, marginBottom:8, color:'var(--blue)' } }, 'Nuevo producto en '+catSel),
          h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:8, marginBottom:8 } },
            h('div', null,
              h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Nombre *'),
              h('input', { value:newProdForm.nom, placeholder:'Ej: Torreta LED amber', onChange:e=>setNewProdForm({...newProdForm,nom:e.target.value}), style:{ fontSize:12 } }),
            ),
            h('div', null,
              h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Subcategoría'),
              h('input', { value:newProdForm.sub||'', placeholder:'Ej: Iluminación', onChange:e=>setNewProdForm({...newProdForm,sub:e.target.value}), style:{ fontSize:12 } }),
            ),
            h('div', null,
              h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Precio base c/IVA'),
              h(NumInput, { value:newProdForm.price||0, onChange:v=>setNewProdForm({...newProdForm,price:v}), style:{ fontSize:12 } }),
            ),
          ),
          // Foto
          h('div', { style:{ marginBottom:10 } },
            h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:4 } }, 'Foto del producto (opcional)'),
            h('div', { style:{ display:'flex', gap:8, alignItems:'center' } },
              newProdForm.photo && h('img', { src:newProdForm.photo, style:{ width:52, height:52, objectFit:'contain', borderRadius:6, border:'.5px solid var(--b2)', background:'#fff' } }),
              h('div', { style:{ display:'flex', flexDirection:'column', gap:4 } },
                h('label', { style:{ fontSize:11, padding:'5px 12px', border:'.5px solid var(--b2)', borderRadius:'var(--r)', cursor:'pointer', background:'var(--bg1)', color:'var(--t1)', display:'inline-block' } },
                  newProdForm.photo ? '🔄 Cambiar foto' : '📷 Agregar foto',
                  h('input', { type:'file', accept:'image/*', capture:'environment', style:{ display:'none' },
                    onChange: async e => {
                      const file = e.target.files[0]; if(!file) return;
                      const reader = new FileReader();
                      reader.onload = async ev => {
                        // Comprimir a 300px / 50% como el Catálogo principal
                        const img = new Image();
                        img.onload = () => {
                          const maxPx=300, scale=Math.min(1,maxPx/Math.max(img.width,img.height));
                          const c=document.createElement('canvas');
                          c.width=Math.round(img.width*scale); c.height=Math.round(img.height*scale);
                          c.getContext('2d').drawImage(img,0,0,c.width,c.height);
                          setNewProdForm(f=>({...f,photo:c.toDataURL('image/jpeg',0.5)}));
                        };
                        img.src=ev.target.result;
                      };
                      reader.readAsDataURL(file);
                    }
                  }),
                ),
                newProdForm.photo && h('button', { style:{ fontSize:11, color:'var(--red)', padding:'2px 0', border:'none', background:'transparent', cursor:'pointer' }, onClick:()=>setNewProdForm(f=>({...f,photo:''})) }, '✕ Quitar foto'),
              ),
            ),
          ),
          h('div', { style:{ display:'flex', gap:8, alignItems:'center' } },
            h('button', { className:'bp', style:{ fontSize:12, padding:'6px 14px' }, onClick:async ()=>{
              if(!newProdForm.nom.trim()){ alert('Ponle un nombre al producto.'); return; }
              const id='custom-prd-'+Date.now();
              const prod={ id, nom:newProdForm.nom.trim(), sub:newProdForm.sub||'', cat:catSel, price:newProdForm.price||0, photo:newProdForm.photo||'', esVehiculo:false, vis:true };
              const cfg = config || window._lpConfig || {};
              const customs = [...(cfg.customProducts||[]).filter(x=>x.id!==id), prod];
              const newCfg = {...cfg, customProducts:customs};
              window._lpConfig = newCfg;
              if(onSaveConfig) await onSaveConfig(newCfg);
              else { try{ const {saveConfig}=await import('../lib/supabase.js'); const uid=(window._lpGetUID&&window._lpGetUID())||'31daca2f-17ff-4ce1-83ca-99e2b31094b7'; await saveConfig(newCfg, uid); }catch(e){ console.warn('Error guardando:',e); } }
              // Agregar al equipo de esta cotización
              addEquipo(prod);
              setNewProdForm(null);
            }}, 'Crear y agregar'),
            h('span', { style:{ fontSize:11, color:'var(--t2)' } }, 'Se guardará en el Catálogo de la app'),
          ),
        ),
        h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:6 } },
          allCatalog.filter(p=>p.cat===catSel).map(prod=>{
            const ya=cot.equipo.some(e=>e.productoId===prod.id);
            return h('div', { key:prod.id, style:{ padding:'7px 10px', background:ya?'#E1F5EE':'var(--bg2)', borderRadius:'var(--r)', border:'.5px solid var(--b3)', display:'flex', justifyContent:'space-between', alignItems:'center', gap:6 } },
              h('div', { style:{ minWidth:0 } },
                h('div', { style:{ fontSize:12, fontWeight:ya?500:400, color:ya?'#085041':'var(--t1)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' } }, prod.nom),
                h('div', { style:{ fontSize:10, color:'var(--t2)' } }, prod.sub),
              ),
              h('button', { onClick:()=>ya?removeEquipo(cot.equipo.find(e=>e.productoId===prod.id)?.id):addEquipo(prod), style:{ fontSize:12, padding:'3px 8px', flexShrink:0, color:ya?'#085041':'var(--t1)', fontWeight:ya?500:400 } }, ya?'✓':'+'),
            );
          })
        ),
      ),
      cot.equipo.length===0 && h('div', { className:'card', style:{ textAlign:'center', padding:'30px', color:'var(--t2)', fontSize:13 } }, 'Sin equipo. Abre el catálogo arriba.'),
      // Fase 3I-2e -- MÓVIL: tarjetas dedicadas en vez de la tabla de
      // minWidth:700 (que forzaba scroll horizontal en cualquier
      // teléfono). Usa EXACTAMENTE los mismos handlers y campos que la
      // tabla de escritorio -- updEquipo/updCnts/setAllCnts/removeEquipo/
      // liveEquipo -- así que no hay lógica ni cálculo duplicado.
      cot.equipo.length>0 && h('div', { className:'mobile-only mobile-feed' },
        orderedEquipment.map(eRaw=>{
          const e = liveEquipo(eRaw);
          const activas = cot.partidas.filter(p=>p.activo);
          return h('div', { key:e.id, className:'mobile-partida-card', style:{ opacity:e.usar?1:.5 } },
            h('div', { className:'mobile-card-head' },
              h('label', { style:{ display:'flex', alignItems:'center', gap:8, minWidth:0, flex:1, cursor:'pointer' } },
                h('input', { type:'checkbox', checked:e.usar, onChange:ev=>updEquipo(e.id,'usar',ev.target.checked), style:{ width:18, height:18, accentColor:'var(--blue)', flexShrink:0 } }),
                h('div', { style:{ minWidth:0 } },
                  h('div', { style:{ fontSize:13, fontWeight:600, lineHeight:1.3 } }, e.nombre),
                  h('div', { style:{ fontSize:10, color:'var(--t3)' } }, e.cat),
                ),
              ),
              h('button', { onClick:()=>removeEquipo(e.id), style:{ background:'transparent', border:'none', color:'var(--red)', fontSize:18, padding:'0 4px', flexShrink:0 } }, '×'),
            ),
            h('div', { className:'mobile-form-grid' },
              h('label', null, h('span', null, 'Marca'), h('input', { value:e.marca||'', onChange:ev=>updEquipo(e.id,'marca',ev.target.value) })),
              h('label', null, h('span', null, 'Modelo'), h('input', { value:e.modelo||'', onChange:ev=>updEquipo(e.id,'modelo',ev.target.value) })),
              h('label', null, h('span', null, 'Unidad'), h('input', { value:e.unidad||'pz', onChange:ev=>updEquipo(e.id,'unidad',ev.target.value) })),
              h('label', null, h('span', null, 'Costo c/IVA'), h(NumInput, { value:e.costoConIVA, onChange:v=>updEquipo(e.id,'costoConIVA',v) })),
              cot.soloEquipo && (cot.modoEquipo||'margen')==='margen' && h('label', null, h('span', null, 'Margen %'),
                h('input', { type:'number', value:e.margenPropio!=null?Math.round(e.margenPropio*100):'', placeholder:Math.round((cot.margenEquipo||0)*100),
                  onChange:ev=>{ const v=ev.target.value; updEquipo(e.id,'margenPropio', v===''?null:Number(v)/100); } })),
              h('label', null, h('span', null, 'Estatus de costo'),
                h('select', { value:e.est||'Estimado', onChange:ev=>updEquipo(e.id,'est',ev.target.value) },
                  ['Confirmado','Estimado','Heredado','Pendiente MSM','Vencido'].map(o=>h('option',{key:o},o)))),
            ),
            // Cantidades: global si no hay vehículos activos, o una por
            // partida activa -- misma regla exacta que la tabla.
            h('div', { style:{ marginTop:10, paddingTop:10, borderTop:'1px solid var(--b1)' } },
              h('div', { className:'mobile-section-title', style:{ marginBottom:6 } }, activas.length===0 ? 'Cantidad' : 'Cantidad por partida'),
              activas.length === 0
                ? h(NumInput, { value:e.cantidadGlobal||0, onChange:v=>updEquipo(e.id,'cantidadGlobal',v), style:{ width:'100%' } })
                : h('div', null,
                    h('div', { className:'mobile-cnts' }, activas.map(p=>{
                      const pi = parseInt(p.id.replace('P',''))-1;
                      return h('label', { key:p.id }, h('span', null, p.id), h(NumInput, { value:(e.cnts&&e.cnts[pi])||0, onChange:v=>updCnts(e.id,pi,v) }));
                    })),
                    h('button', { onClick:()=>setAllCnts(e.id, 1), style:{ marginTop:6, fontSize:11, width:'100%' } }, '✓ Poner 1 en todas'),
                  ),
            ),
            h('label', { style:{ display:'flex', alignItems:'center', gap:8, marginTop:10, fontSize:12, color:'var(--t2)' } },
              h('input', { type:'checkbox', checked:e.llevaIVA, onChange:ev=>updEquipo(e.id,'llevaIVA',ev.target.checked), style:{ width:16, height:16 } }), 'Lleva IVA'),
          );
        })
      ),
      cot.equipo.length>0 && h('div', { className:'card desktop-only' }, h('div', { className:'tbl-scroll' },
        h('table', { style:{ fontSize:12, minWidth:700 } },
          h('thead', null, h('tr', { style:{ borderBottom:'.5px solid var(--b3)' } },
            h('td', { style:{ padding:'6px 4px', color:'var(--t2)', fontSize:10, width:30 } }, 'Usar'),
            h('td', { style:{ padding:'6px 4px', color:'var(--t2)', fontSize:10, width:52 } }, 'Todas'),
            h('td', { style:{ padding:'6px 8px', color:'var(--t2)', fontSize:10 } }, 'Producto'),
            h('td', { style:{ padding:'6px 4px', color:'var(--t2)', fontSize:10, width:95 } }, 'Costo c/IVA'),
            cot.soloEquipo && (cot.modoEquipo||'margen')==='margen' && h('td', { style:{ padding:'6px 4px', color:'#9B7EDE', fontSize:10, width:70, textAlign:'center' } }, 'Margen %'),
            // Fase 3F-1 -- si NO hay partidas de vehículo activas, se
            // muestra UNA sola columna "Cantidad" (captura global) en vez
            // de una columna por partida -- el caso con vehículos activos
            // se queda EXACTAMENTE igual, sin ningún cambio.
            ...(cot.partidas.filter(p=>p.activo).length === 0
              ? [h('td', { key:'cant-global-th', style:{ padding:'6px 4px', color:'var(--t2)', fontSize:10, width:70, textAlign:'center' } }, 'Cantidad')]
              : cot.partidas.filter(p=>p.activo).map(p=>h('td',{key:p.id,style:{padding:'6px 4px',color:'var(--blue)',fontSize:10,width:52,textAlign:'center'}},p.id,h('br'),h('span',{style:{fontSize:9,color:'var(--t3)'}},p.cantidad,' uds')))
            ),
            h('td', { style:{ padding:'6px 4px', color:'var(--t2)', fontSize:10, width:38, textAlign:'center' } }, 'IVA'),
            h('td', { style:{ padding:'6px 4px', color:'var(--t2)', fontSize:10, width:115 } }, 'Estatus'),
            h('td', { style:{ padding:'6px 4px', width:24 } }),
          )),
          h('tbody', null, orderedEquipment.map(eRaw=>{ const e=liveEquipo(eRaw);
            const days=daysOld(e.fechaCosto), ageC=days===null?'':days>120?'var(--red)':days>60?'var(--amber)':'';
            const estBg=e.est==='Confirmado'?'#E1F5EE':e.est==='Vencido'?'#FCEBEB':'#FAEEDA';
            const estTx=e.est==='Confirmado'?'#085041':e.est==='Vencido'?'#791F1F':'#633806';
            return h('tr', { key:e.id, style:{ borderBottom:'.5px solid var(--b3)', opacity:e.usar?1:.45 } },
              h('td', { style:{ padding:'6px 4px', textAlign:'center' } },
                h('input', { type:'checkbox', checked:e.usar, onChange:ev=>updEquipo(e.id,'usar',ev.target.checked), style:{ width:14, height:14, accentColor:'var(--blue)' } }),
              ),
              h('td', { style:{ padding:'4px 4px', textAlign:'center' } }, (() => {
                const activePis = cot.partidas.filter(p=>p.activo).map(p=>parseInt(p.id.replace('P',''))-1);
                const todas1 = activePis.length>0 && activePis.every(pi=>(e.cnts&&e.cnts[pi])||0 > 0);
                return h('button', { onClick:()=>setAllCnts(e.id, todas1?0:1), title:todas1?'Limpiar todas':'Poner 1 en todas las partidas activas',
                  style:{ fontSize:10, padding:'2px 7px', borderRadius:6, border:'1px solid '+(todas1?'#E24B4A55':'var(--blue-border)'), color:todas1?'var(--red)':'var(--blue)', background:'transparent', cursor:'pointer', whiteSpace:'nowrap' } },
                  todas1 ? '✗ Limpiar' : '✓ Todas');
              })()),
              h('td', { style:{ padding:'6px 8px' } },
                h('div', { style:{ fontWeight:e.usar?500:400 } }, e.nombre),
                h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:4 } }, e.cat),
                h('div', { style:{ display:'flex', gap:4, flexWrap:'wrap' } },
                  h('input', { value:e.marca||'', onChange:ev=>updEquipo(e.id,'marca',ev.target.value), placeholder:'Marca', style:{ fontSize:10, padding:'2px 5px', width:80, border:'1px solid var(--b2)', borderRadius:5 } }),
                  h('input', { value:e.modelo||'', onChange:ev=>updEquipo(e.id,'modelo',ev.target.value), placeholder:'Modelo', style:{ fontSize:10, padding:'2px 5px', width:90, border:'1px solid var(--b2)', borderRadius:5 } }),
                  h('input', { value:e.unidad||'pz', onChange:ev=>updEquipo(e.id,'unidad',ev.target.value), placeholder:'Unidad', style:{ fontSize:10, padding:'2px 5px', width:44, border:'1px solid var(--b2)', borderRadius:5 } }),
                ),
              ),
              h('td', { style:{ padding:'6px 4px' } }, h(NumInput, { value:e.costoConIVA, onChange:v=>updEquipo(e.id,'costoConIVA',v), style:{ width:90, fontSize:11, padding:'3px 5px' } })),
              cot.soloEquipo && (cot.modoEquipo||'margen')==='margen' && h('td', { style:{ padding:'6px 4px', textAlign:'center' } },
                h('input', { type:'number', value:e.margenPropio!=null?Math.round(e.margenPropio*100):'', placeholder:Math.round((cot.margenEquipo||0)*100),
                  onChange:ev=>{ const v=ev.target.value; updEquipo(e.id,'margenPropio', v===''?null:Number(v)/100); },
                  style:{ width:56, fontSize:11, padding:'3px 5px', textAlign:'center', border:'1px solid var(--b2)', borderRadius:6, color: e.margenPropio!=null?'#9B7EDE':'var(--t3)' } })),
              ...(cot.partidas.filter(p=>p.activo).length === 0
                ? [h('td', { key:'cant-global-td', style:{ padding:'6px 4px', textAlign:'center' } }, h(NumInput, { value:e.cantidadGlobal||0, onChange:v=>updEquipo(e.id,'cantidadGlobal',v), style:{ width:56, fontSize:11, padding:'3px 4px', textAlign:'center' } }))]
                : cot.partidas.filter(p=>p.activo).map(p=>{ const pi=parseInt(p.id.replace('P',''))-1; return h('td',{key:p.id,style:{padding:'6px 4px',textAlign:'center'}},h(NumInput,{value:(e.cnts&&e.cnts[pi])||0,onChange:v=>updCnts(e.id,pi,v),style:{width:46,fontSize:11,padding:'3px 4px',textAlign:'center'}})); })
              ),
              h('td', { style:{ padding:'6px 4px', textAlign:'center' } }, h('input', { type:'checkbox', checked:e.llevaIVA, onChange:ev=>updEquipo(e.id,'llevaIVA',ev.target.checked), style:{ width:14, height:14 } })),
              h('td', { style:{ padding:'6px 4px' } },
                h('select', { value:e.est||'Estimado', onChange:ev=>updEquipo(e.id,'est',ev.target.value), style:{ fontSize:10, padding:'3px 5px', background:estBg, color:estTx, border:'none', borderRadius:8, cursor:'pointer', width:'100%' } },
                  ['Confirmado','Estimado','Heredado','Pendiente MSM','Vencido'].map(o=>h('option',{key:o},o))
                ),
              ),
              h('td', { style:{ padding:'6px 4px' } }, h('button', { onClick:()=>removeEquipo(e.id), style:{ background:'transparent', border:'none', color:'var(--red)', cursor:'pointer', fontSize:14, padding:'2px 4px' } }, '×')),
            );
          }))
        )
      )),
      h(NavButtons),
    ),

    // ══ Fase 3G — SERVICIOS FORMALES (instalación/mantenimiento/
    // configuración/capacitación/etc.) — independiente de partidas de
    // vehículo y de equipo/catálogo. Lista manual editable, mismo patrón
    // visual que retornos (extras). ══
    tab==='servicios' && h('div', null,
      h('div', { className:'card', style:{ marginBottom:14 } },
        h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 } },
          h('div', { style:{ fontSize:13, fontWeight:600 } }, 'Servicios (instalación, mantenimiento, capacitación, etc.)'),
          h('button', { className:'bp', onClick:addServicio }, '+ Agregar servicio'),
        ),
        (cot.servicios||[]).length===0
          ? h('div', { style:{ fontSize:12, color:'var(--t3)', padding:'14px 0', textAlign:'center' } }, 'Sin servicios agregados. Usa "+ Agregar servicio" para capturar instalación, configuración, mantenimiento, capacitación, u otro servicio manual.')
          : (cot.servicios||[]).map(s => h('div', { key:s.id, style:{ display:'flex', flexDirection:'column', gap:8, padding:'12px 14px', marginBottom:10, borderRadius:'var(--r)', border:'.5px solid var(--b2)', background:s.usar?'transparent':'var(--bg2)', opacity:s.usar?1:.6 } },
            h('div', { style:{ display:'flex', gap:8, alignItems:'center' } },
              h('input', { type:'checkbox', checked:s.usar, onChange:e=>updServicio(s.id,'usar',e.target.checked), style:{ width:16, height:16, cursor:'pointer', flexShrink:0 } }),
              h('input', { value:s.nombre, onChange:e=>updServicio(s.id,'nombre',e.target.value), placeholder:'Nombre del servicio (ej. Instalación de cámaras)', style:{ flex:2, fontSize:12, fontWeight:500 } }),
              h('button', { onClick:()=>removeServicio(s.id), style:{ fontSize:11, color:'var(--red)', background:'transparent', border:'none', cursor:'pointer', flexShrink:0 } }, '✕ Quitar'),
            ),
            h('input', { value:s.descripcion, onChange:e=>updServicio(s.id,'descripcion',e.target.value), placeholder:'Descripción (opcional)', style:{ fontSize:11 } }),
            h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))', gap:8 } },
              h('div', null, h('div', { style:{ fontSize:10, color:'var(--t3)', marginBottom:3 } }, 'Unidad'), h('input', { value:s.unidad, onChange:e=>updServicio(s.id,'unidad',e.target.value), style:{ fontSize:12, width:'100%', boxSizing:'border-box' } })),
              h('div', null, h('div', { style:{ fontSize:10, color:'var(--t3)', marginBottom:3 } }, 'Cantidad'), h(NumInput, { value:s.cantidad, onChange:v=>updServicio(s.id,'cantidad',Number(v)||0), style:{ fontSize:12, width:'100%', boxSizing:'border-box' } })),
              h('div', null, h('div', { style:{ fontSize:10, color:'var(--t3)', marginBottom:3 } }, 'Proveedor'), h('input', { value:s.proveedor, onChange:e=>updServicio(s.id,'proveedor',e.target.value), style:{ fontSize:12, width:'100%', boxSizing:'border-box' } })),
              h('div', null, h('div', { style:{ fontSize:10, color:'var(--t3)', marginBottom:3 } }, 'Costo unitario'), h(NumInput, { value:s.costoUnitario, onChange:v=>updServicio(s.id,'costoUnitario',Number(v)||0), style:{ fontSize:12, width:'100%', boxSizing:'border-box' } })),
              h('div', null, h('div', { style:{ fontSize:10, color:'var(--t3)', marginBottom:3 } }, 'Precio unitario'), h(NumInput, { value:s.precioUnitario, onChange:v=>updServicio(s.id,'precioUnitario',Number(v)||0), style:{ fontSize:12, width:'100%', boxSizing:'border-box' } })),
            ),
            h('label', { style:{ display:'flex', alignItems:'center', gap:6, fontSize:11, color:'var(--t2)' } },
              h('input', { type:'checkbox', checked:s.llevaIVA, onChange:e=>updServicio(s.id,'llevaIVA',e.target.checked), style:{ width:14, height:14 } }), 'Lleva IVA',
            ),
            h('input', { value:s.notas, onChange:e=>updServicio(s.id,'notas',e.target.value), placeholder:'Notas (opcional)', style:{ fontSize:11 } }),
          )),
      ),
      h(NavButtons),
    ),

    // ══ 3. RETORNOS E ISR ══
    tab==='extras' && h('div', null,
      h('div', { className:'card', style:{ marginBottom:14 } },
        h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 } },
          h('div', null,
            h('div', { style:{ fontSize:14, fontWeight:500 } }, 'Retornos y comisiones'),
            h('div', { style:{ fontSize:11, color:'var(--t2)', marginTop:2 } }, 'Se incluyen en el costo total del proyecto.'),
          ),
          h('button', { className:'bp', onClick:addRetorno, style:{ fontSize:12 } }, '+ Agregar retorno'),
        ),
        cot.retornos.length===0 && h('div', { style:{ color:'var(--t2)', fontSize:13, padding:'12px 0' } }, 'Sin retornos configurados.'),
        cot.retornos.map(r=>h('div', { key:r.id, style:{ display:'grid', gridTemplateColumns:'1fr 1fr 100px 60px 30px', gap:8, alignItems:'center', padding:'10px 0', borderBottom:'.5px solid var(--b3)' } },
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Nombre'), h('input', { value:r.nombre||'', onChange:e=>updRetorno(r.id,'nombre',e.target.value), style:{ fontSize:12 } })),
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Base'), h('select', { value:r.base, onChange:e=>updRetorno(r.id,'base',e.target.value), style:{ fontSize:12 } }, BASES_RETORNO.map(b=>h('option',{key:b},b)))),
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, r.base&&r.base.startsWith('%')?'%':'$'), h(NumInput, { value:r.valor, onChange:v=>updRetorno(r.id,'valor',v), style:{ fontSize:12 } })),
          h('div', { style:{ textAlign:'center' } }, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:6 } }, 'Activo'), h('input', { type:'checkbox', checked:r.activo, onChange:e=>updRetorno(r.id,'activo',e.target.checked), style:{ width:15, height:15, accentColor:'var(--blue)' } })),
          h('button', { onClick:()=>removeRetorno(r.id), style:{ background:'transparent', border:'none', color:'var(--red)', cursor:'pointer', fontSize:16, padding:0 } }, '×'),
        )),
        cot.retornos.filter(r=>r.activo).length>0 && h('div', { style:{ display:'flex', justifyContent:'flex-end', paddingTop:10, fontSize:13, fontWeight:500 } }, 'Total retornos: ', h('span', { style:{ color:'var(--red)', marginLeft:8 } }, fmt(calc.totalRetornos))),
      ),
      h('div', { className:'card' },
        h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 } },
          h('div', null,
            h('div', { style:{ fontSize:14, fontWeight:500 } }, 'Fianzas, ISR y costos financieros'),
            h('div', { style:{ fontSize:11, color:'var(--t2)', marginTop:2 } }, 'Se incluyen en el costo total del proyecto.'),
          ),
          h('button', { className:'bp', onClick:addFianza, style:{ fontSize:12 } }, '+ Agregar concepto'),
        ),
        h('div', { style:{ marginBottom:12 } },
          ['Fianza de cumplimiento 5%','Fianza de anticipo','ISR','Costo financiero'].map(label=>
            h('button', { key:label, onClick:()=>updCot({...cot,fianzas:[...cot.fianzas,{id:uid('FZ'),nombre:label,base:'% sobre venta c/IVA',valor:label==='Fianza de cumplimiento 5%'?5:label==='ISR'?1.5:2,activo:true,llevaIVA:false}]}), style:{ fontSize:11, padding:'4px 10px', color:'var(--t2)', border:'.5px solid var(--b2)', borderRadius:8, marginRight:6, marginBottom:4 } }, '+ ',label)
          )
        ),
        cot.fianzas.map(f=>h('div', { key:f.id, style:{ display:'grid', gridTemplateColumns:'1fr 1fr 100px 60px 30px', gap:8, alignItems:'center', padding:'10px 0', borderBottom:'.5px solid var(--b3)' } },
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Concepto'), h('input', { value:f.nombre||'', onChange:e=>updFianza(f.id,'nombre',e.target.value), style:{ fontSize:12 } })),
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Base'), h('select', { value:f.base, onChange:e=>updFianza(f.id,'base',e.target.value), style:{ fontSize:12 } }, BASES_FIANZA.map(b=>h('option',{key:b},b)))),
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, f.base&&f.base.startsWith('%')?'%':'$'), h(NumInput, { value:f.valor, onChange:v=>updFianza(f.id,'valor',v), style:{ fontSize:12 } })),
          h('div', { style:{ textAlign:'center' } }, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:6 } }, 'Activo'), h('input', { type:'checkbox', checked:f.activo, onChange:e=>updFianza(f.id,'activo',e.target.checked), style:{ width:15, height:15, accentColor:'var(--blue)' } })),
          h('button', { onClick:()=>removeFianza(f.id), style:{ background:'transparent', border:'none', color:'var(--red)', cursor:'pointer', fontSize:16, padding:0 } }, '×'),
        )),
        cot.fianzas.filter(f=>f.activo).length>0 && h('div', { style:{ display:'flex', justifyContent:'flex-end', paddingTop:10, fontSize:13, fontWeight:500 } }, 'Total fianzas: ', h('span', { style:{ color:'var(--red)', marginLeft:8 } }, fmt(calc.totalFianzas))),
      ),
      // ── Condiciones de la cotización (lista) ──
      h('div', { className:'card' },
        h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12, flexWrap:'wrap', gap:8 } },
          h('div', null,
            h('div', { style:{ fontSize:14, fontWeight:500 } }, 'Condiciones de la cotización'),
            h('div', { style:{ fontSize:11, color:'var(--t2)', marginTop:2 } }, 'Cada condición (título + texto) aparece en el PDF de la cotización al cliente.'),
          ),
          h('button', { className:'bp', onClick:()=>addCondicion('',''), style:{ fontSize:12 } }, '+ Agregar condición'),
        ),
        // Biblioteca de condiciones guardadas (reusables)
        (() => {
          const guardadas = (config && config.condicionesGuardadas) || [];
          const guardarEnBiblioteca = async () => {
            const lista = cot.condicionesLista||[];
            if (lista.length===0) { alert('No hay condiciones en esta cotización para guardar.'); return; }
            if (!onSaveConfig) return;
            const cfg = config || {};
            // Evitar duplicados por título+texto
            const existentes = cfg.condicionesGuardadas || [];
            const nuevas = lista.filter(c=>(c.titulo||c.texto)).map(c=>({titulo:c.titulo||'',texto:c.texto||''}))
              .filter(n=>!existentes.some(e=>e.titulo===n.titulo && e.texto===n.texto));
            if (nuevas.length===0) { alert('Estas condiciones ya están en tu biblioteca.'); return; }
            await onSaveConfig({...cfg, condicionesGuardadas:[...existentes, ...nuevas]});
            alert('✅ '+nuevas.length+' condición(es) guardada(s) en tu biblioteca para reusar.');
          };
          return h('div', { style:{ marginBottom:12, padding:'10px 12px', background:'var(--bg2)', borderRadius:8 } },
            h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexWrap:'wrap' } },
              h('div', { style:{ fontSize:11, fontWeight:600, color:'var(--t2)' } }, '📚 Biblioteca de condiciones'),
              (cot.condicionesLista||[]).length>0 && h('button', { onClick:guardarEnBiblioteca, style:{ fontSize:11, padding:'4px 10px', color:'var(--blue)', border:'.5px solid var(--blue)44', borderRadius:8, background:'transparent', cursor:'pointer' } }, '💾 Guardar estas en biblioteca'),
            ),
            guardadas.length>0
              ? h('div', { style:{ marginTop:8, display:'flex', gap:6, flexWrap:'wrap' } },
                  guardadas.map((g,i)=>h('button', { key:i, onClick:()=>addCondicion(g.titulo,g.texto), title:g.texto, style:{ fontSize:11, padding:'4px 10px', color:'var(--t1)', border:'.5px solid var(--b2)', borderRadius:8, background:'var(--bg1)', cursor:'pointer' } }, '+ '+(g.titulo||g.texto.slice(0,20))))
                )
              : h('div', { style:{ fontSize:11, color:'var(--t3)', marginTop:6 } }, 'Aún no guardas condiciones. Agrégalas abajo y usa "Guardar en biblioteca" para reusarlas después.'),
          );
        })(),
        // Plantillas rápidas frecuentes
        h('div', { style:{ marginBottom:12, display:'flex', gap:6, flexWrap:'wrap' } },
          [
            ['Forma de pago','Favor de especificar en la orden de compra: uso de CFDI, método y forma de pago.'],
            ['Tiempo de entrega','Tiempo de entrega aproximado; las fechas de entrega pueden variar.'],
            ['Garantía','12 meses a partir de la entrega en almacén del cliente contra defectos de fabricación.'],
            ['Garantía (logística)','En caso de garantía, no nos responsabilizamos por pago de fletes o servicio de logística para el arribo a revisión y diagnóstico en laboratorio.'],
            ['Envío','Servicio de envío no incluido.'],
            ['Instalación','Ninguna solución incluye servicio de instalación en el costo ofertado, salvo que se especifique.'],
            ['Cambios y devoluciones','No se hacen cambios ni devoluciones de equipo en línea industrial.'],
            ['Cancelación','Una vez aceptada la cotización y/o enviada la orden de compra, si desea cancelar tendrá una penalización del 10% sobre el monto de la cotización u orden de compra.'],
            ['Trabajos de terceros','No nos hacemos responsables por instalaciones o modificaciones efectuadas por personal ajeno a esta empresa.'],
            ['Vigencia','Esta cotización tiene una vigencia de 20 días naturales.'],
          ].map(([t,tx])=>h('button', { key:t, onClick:()=>addCondicion(t,tx), style:{ fontSize:11, padding:'4px 10px', color:'var(--t2)', border:'.5px solid var(--b2)', borderRadius:8 } }, '+ '+t))
        ),
        (cot.condicionesLista||[]).length===0 && h('div', { style:{ color:'var(--t2)', fontSize:13, padding:'8px 0' } }, 'Sin condiciones. Agrega una o usa una plantilla de arriba.'),
        (cot.condicionesLista||[]).map((c,idx)=>h('div', { key:c.id, style:{ display:'grid', gridTemplateColumns:'auto 1fr 30px', gap:10, alignItems:'start', padding:'12px 0', borderBottom:'.5px solid var(--b3)' } },
          h('div', { style:{ display:'flex', flexDirection:'column', gap:2, paddingTop:20 } },
            h('button', { onClick:()=>moverCondicion(c.id,-1), disabled:idx===0, style:{ background:'transparent', border:'none', cursor:idx===0?'default':'pointer', color:idx===0?'var(--b2)':'var(--t2)', fontSize:12, padding:0 } }, '▲'),
            h('button', { onClick:()=>moverCondicion(c.id,1), disabled:idx===(cot.condicionesLista||[]).length-1, style:{ background:'transparent', border:'none', cursor:'pointer', color:'var(--t2)', fontSize:12, padding:0 } }, '▼'),
          ),
          h('div', null,
            h('input', { value:c.titulo||'', onChange:e=>updCondicion(c.id,'titulo',e.target.value), placeholder:'Título (ej. Tiempo de entrega)', style:{ fontSize:12, fontWeight:600, marginBottom:6, width:'100%' } }),
            h('textarea', { value:c.texto||'', onChange:e=>updCondicion(c.id,'texto',e.target.value), placeholder:'Texto de la condición...', rows:2, style:{ fontSize:12, width:'100%', resize:'vertical', fontFamily:'inherit' } }),
          ),
          h('button', { onClick:()=>removeCondicion(c.id), style:{ background:'transparent', border:'none', color:'var(--red)', cursor:'pointer', fontSize:16, padding:0, paddingTop:20 } }, '×'),
        )),
      ),
      h(NavButtons),
    ),

    // ══ 4. FINANZAS (Corrida financiera) ══
    tab==='finanzas' && h('div', null,
      // ── Configuración de desglose comercial ──
      h('div', { className:'card', style:{ marginBottom:14, borderLeft:'3px solid var(--blue)' } },
        h('div', { style:{ display:'flex', justifyContent:'space-between', gap:12, alignItems:'flex-start', marginBottom:12, flexWrap:'wrap' } },
          h('div', null,
            h('div', { style:{ fontSize:14, fontWeight:600 } }, 'Configuración de desglose comercial'),
            h('div', { style:{ fontSize:11, color:'var(--t2)', marginTop:3, maxWidth:720 } },
              'Permite mostrar precios comerciales individuales al cliente. Los costos internos y márgenes nunca se copian al desglose ni al PDF.'
            ),
          ),
          h('label', { style:{ display:'flex', alignItems:'center', gap:8, fontSize:12, fontWeight:600, cursor:canEditCommercial?'pointer':'default' } },
            h('input', { type:'checkbox', checked:commercialCfg.enabled===true, disabled:!canEditCommercial, onChange:e=>setCommercialEnabled(e.target.checked), style:{ width:16, height:16 } }),
            'Mostrar precios individuales al cliente',
          ),
        ),

        activeParts.length===0
          ? h('div', { style:{ padding:10, background:'var(--amber-bg)', color:'var(--amber)', borderRadius:'var(--r)', fontSize:12 } }, 'El desglose con vehículo requiere al menos una partida activa.')
          : h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:10, marginBottom:12 } },
              ...activeParts.map(p=>h('div', { key:p.id },
                h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:4 } }, 'Precio comercial del vehículo c/IVA · ',p.id),
                h('input', {
                  type:'number', min:'0', step:'0.01',
                  disabled:!canEditCommercial,
                  value:(commercialCfg.vehiclePricesByPartCents?.[p.id]||0) ? (commercialCfg.vehiclePricesByPartCents[p.id]/100) : '',
                  onChange:e=>setVehicleCommercialPrice(p.id,e.target.value),
                  placeholder:'0.00',
                  style:{ fontSize:13 },
                }),
                h('div', { style:{ fontSize:10, color:'var(--t3)', marginTop:3 } }, [p.marca,p.modelo,p.version].filter(Boolean).join(' '),' · ',p.cantidad||0,' unidad(es)'),
              )),
            ),

        h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(3,minmax(160px,1fr))', gap:8, marginBottom:12 } },
          h('div', { className:'metric' },
            h('div', { style:{ fontSize:10, color:'var(--t2)' } }, 'Total cotización c/IVA'),
            h('div', { style:{ fontSize:14, fontWeight:600 } }, commercialDraft.totals ? moneyFromCents(commercialDraft.totals.totalWithTaxCents) : fmt(calc.ventaTotal)),
          ),
          h('div', { className:'metric' },
            h('div', { style:{ fontSize:10, color:'var(--t2)' } }, 'Vehículo(s) comercial c/IVA'),
            h('div', { style:{ fontSize:14, fontWeight:600 } }, commercialDraft.totals ? moneyFromCents(commercialDraft.totals.vehicleWithTaxCents) : '—'),
          ),
          h('div', { className:'metric' },
            h('div', { style:{ fontSize:10, color:'var(--t2)' } }, 'Equipamiento comercial c/IVA'),
            h('div', { style:{ fontSize:14, fontWeight:600, color:'var(--blue)' } }, commercialDraft.totals ? moneyFromCents(commercialDraft.totals.equipmentWithTaxCents) : '—'),
          ),
        ),

        missingCommercialCosts.length>0 && h('div', { style:{ padding:10, background:'var(--red-bg)', color:'var(--red)', border:'1px solid var(--red-border)', borderRadius:'var(--r)', fontSize:11, marginBottom:10 } },
          h('strong', null, 'Desglose bloqueado: '), missingCommercialCosts.length,' concepto(s) visibles tienen costo faltante o igual a cero.',
          h('div', { style:{ marginTop:5, color:'var(--t2)' } },
            missingCommercialCosts.slice(0,8).map(x=>x.name).join(' · '),
            missingCommercialCosts.length>8?' · …':''
          ),
        ),

        commercialCfg.enabled && !commercialValidation.ok && h('div', { style:{ padding:10, background:'var(--amber-bg)', color:'var(--amber)', borderRadius:'var(--r)', fontSize:11, marginBottom:10 } },
          h('strong', null, 'Antes de emitir PDF desglosado: '), commercialValidation.errors.join(' · ')
        ),

        h('div', { style:{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:commercialCfg.allocation?12:0 } },
          h('button', {
            className:'bp',
            disabled:!canEditCommercial || !commercialDraft.ok,
            onClick:recalcCommercialBreakdown,
          }, 'Distribuir proporcionalmente'),
          h('span', { style:{ fontSize:10, color:'var(--t3)' } },
            commercialDraft.ok
              ? 'La distribución usa centavos enteros y corrige el redondeo de forma determinística.'
              : 'Completa precios comerciales y costos reales antes de distribuir.'
          ),
        ),

        commercialCfg.allocation && h('div', null,
          h('div', { style:{ fontSize:11, fontWeight:600, marginBottom:6 } }, 'Vista previa del desglose'),
          h('div', { className:'tbl-scroll', style:{ overflowX:'auto' } },
            h('table', { style:{ fontSize:11 } },
              h('thead', null, h('tr', null,
                h('th', null, 'Concepto'), h('th', { style:{ textAlign:'center' } }, 'Cant.'),
                h('th', { style:{ textAlign:'right' } }, 'P.Unit s/IVA'),
                h('th', { style:{ textAlign:'right' } }, 'Subtotal s/IVA'),
                h('th', { style:{ textAlign:'right' } }, 'IVA'),
                h('th', { style:{ textAlign:'right' } }, 'Total c/IVA'),
              )),
              h('tbody', null,
                ...(commercialCfg.allocation.vehicles||[]).map(v=>h('tr', { key:'veh-'+v.partId },
                  h('td', null, h('strong', null, v.name||v.partId)),
                  h('td', { style:{ textAlign:'center' } }, v.quantity),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(v.unitNetCents)),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(v.netCents)),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(v.taxCents)),
                  h('td', { style:{ textAlign:'right', fontWeight:600 } }, moneyFromCents(v.grossCents)),
                )),
                ...orderedCommercialLines.map(l=>h('tr', { key:l.key },
                  h('td', null, l.name),
                  h('td', { style:{ textAlign:'center' } }, l.quantity),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(l.unitNetCents)),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(l.netCents)),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(l.taxCents)),
                  h('td', { style:{ textAlign:'right', fontWeight:600 } }, moneyFromCents(l.grossCents)),
                )),
              ),
              h('tfoot', null,
                h('tr', { className:'total-row' },
                  h('td', { colSpan:3 }, h('strong', null, 'TOTAL')),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(commercialCfg.allocation.subtotalCents)),
                  h('td', { style:{ textAlign:'right' } }, moneyFromCents(commercialCfg.allocation.taxCents)),
                  h('td', { style:{ textAlign:'right', fontWeight:700, color:'var(--blue)' } }, moneyFromCents(commercialCfg.allocation.totalWithTaxCents)),
                ),
              ),
            ),
          ),
        ),
      ),

      // ── Pre-cálculo por partida (evita re-calcular en cada celda) ──
      (() => {
        const pdata = activeParts.map(p => {
          const pi = parseInt(p.id.replace('P',''))-1, qty = p.cantidad||0;
          const vehCIVA = (p.costoMSMS||0)*qty;
          const vehSIVA = vehCIVA/(1+IVA);
          const eqCIVA  = cot.equipo.filter(e=>e.usar).reduce((s,e)=>{ const c=(e.cnts&&e.cnts[pi])||0; return s+(e.costoConIVA||0)*c; },0)*qty;
          const eqSIVA  = cot.equipo.filter(e=>e.usar).reduce((s,e)=>{ const c=(e.cnts&&e.cnts[pi])||0; return s+(e.llevaIVA?(e.costoConIVA||0)/(1+IVA):(e.costoConIVA||0))*c; },0)*qty;
          const costoUnitSIVA = qty>0 ? vehSIVA/qty + eqSIVA/qty : 0;
          let pvUnitSIVA = 0;
          if(p.modoPrecio==='Techo presupuestal') pvUnitSIVA=(p.techo||0)>0?(p.techo||0)/(1+IVA)/qty:costoUnitSIVA;
          else if(p.modoPrecio==='Utilidad deseada $') pvUnitSIVA=costoUnitSIVA+(p.utilidadDeseada||0);
          else pvUnitSIVA=costoUnitSIVA*(1+(p.utilidadPct||0));
          const ventaSIVA = pvUnitSIVA*qty;
          const ventaCIVA = ventaSIVA*(1+IVA);
          const utilCoches = ventaSIVA - (vehSIVA+eqSIVA);
          // costos del trato proporcionales a la venta de esta partida
          const prop = calc.ventaTotal>0 ? ventaCIVA/calc.ventaTotal : 1/activeParts.length;
          const ivaPartida = calc.ivaAUtilidad * prop;
          return { p, qty, vehCIVA, eqCIVA, ventaCIVA, ventaSIVA, utilCoches, prop, ivaPartida };
        });
        const costoTrato = (item) => {
          const val=Number(item.valor||0);
          if(item.base==='% sobre venta c/IVA') return calc.ventaTotal*val/100;
          if(item.base==='% sobre venta s/IVA') return calc.ventaSIVA*val/100;
          if(item.base==='Monto fijo por unidad') return val*calc.unidades;
          return val;
        };
        const costoTratoPart = (item, pd) => {
          const val=Number(item.valor||0);
          if(item.base==='% sobre venta c/IVA') return pd.ventaCIVA*val/100;
          if(item.base==='% sobre venta s/IVA') return pd.ventaSIVA*val/100;
          if(item.base==='Monto fijo por unidad') return val*(pd.qty||0);
          return costoTrato(item)*pd.prop;
        };
        const retActivos  = cot.retornos.filter(r=>r.activo);
        const fianzActivas= cot.fianzas.filter(f=>f.activo);
        const col  = (c,bold,right) => ({ padding: right?'9px 20px':'9px 12px', textAlign:'right', color:c, fontWeight:bold?600:400 });
        const colH = (c,sz) => ({ padding:'10px 20px', fontWeight:600, fontSize:sz||12, color:c });

        return h('div', { className:'card', style:{ marginBottom:12, overflow:'hidden', padding:0 } },
          h('div', { style:{ padding:'12px 20px', borderBottom:'.5px solid var(--b1)' } },
            h('span', { style:{ fontSize:13, fontWeight:500 } }, 'Corrida financiera'),
          ),
          // Fase 3I-2f -- la Corrida financiera es una tabla de
          // CONCEPTO + columnas por partida de vehículo: su valor está
          // justamente en comparar columnas lado a lado, así que
          // convertirla a tarjetas destruiría su propósito. Se conserva
          // como tabla con scroll horizontal CONTROLADO (única excepción
          // permitida), no como escritorio comprimido. Es admin-only
          // (pestaña Finanzas) y de lectura, no de captura.
          h('div', { className:'tbl-scroll', style:{ overflowX:'auto' } },
            h('table', { style:{ fontSize:12, width:'100%', borderCollapse:'collapse' } },
              h('thead', null,
                h('tr', { style:{ borderBottom:'.5px solid var(--b1)' } },
                  h('th', { style:{ padding:'8px 20px', textAlign:'left', fontSize:11, fontWeight:500, color:'var(--t2)', letterSpacing:'.4px' } }, 'CONCEPTO'),
                  ...pdata.map(({p})=>h('th', { key:p.id, style:{ padding:'8px 12px', textAlign:'right', fontSize:11, fontWeight:500, color:'var(--blue)', letterSpacing:'.4px' } }, p.id,' ',[p.marca,p.modelo].filter(Boolean).join(' ').slice(0,16),' ×',p.cantidad||0)),
                  h('th', { style:{ padding:'8px 20px', textAlign:'right', fontSize:11, fontWeight:500, color:'var(--t2)', letterSpacing:'.4px' } }, 'TOTAL'),
                )
              ),
              h('tbody', null,
                // VENTA
                h('tr', { style:{ background:'var(--bg2)' } },
                  h('td', { colSpan:pdata.length+2, style:{ padding:'6px 20px', fontSize:10, fontWeight:600, color:'var(--t2)', letterSpacing:'.4px' } }, 'VENTA'),
                ),
                h('tr', { style:{ borderBottom:'.5px solid var(--b1)' } },
                  h('td', { style:{ padding:'9px 20px', color:'var(--t2)' } }, 'Venta total c/IVA'),
                  ...pdata.map(({p,ventaCIVA})=>h('td', { key:p.id, style:col('var(--blue)',true,false) }, fmt(ventaCIVA))),
                  h('td', { style:col('var(--blue)',true,true) }, fmt(calc.ventaTotal)),
                ),
                // COSTOS
                h('tr', { style:{ background:'var(--bg2)' } },
                  h('td', { colSpan:pdata.length+2, style:{ padding:'6px 20px', fontSize:10, fontWeight:600, color:'var(--t2)', letterSpacing:'.4px' } }, 'COSTOS'),
                ),
                h('tr', null,
                  h('td', { style:{ padding:'9px 20px', color:'var(--t2)' } }, 'Vehículos c/IVA'),
                  ...pdata.map(({p,vehCIVA})=>h('td', { key:p.id, style:col('var(--t2)',false,false) }, fmt(vehCIVA))),
                  h('td', { style:col('var(--t2)',false,true) }, fmt(calc.costoVehCIVA)),
                ),
                h('tr', { style:{ borderBottom:'.5px solid var(--b1)' } },
                  h('td', { style:{ padding:'9px 20px', color:'var(--t2)' } }, 'Equipo c/IVA'),
                  ...pdata.map(({p,eqCIVA})=>h('td', { key:p.id, style:col('var(--t2)',false,false) }, fmt(eqCIVA))),
                  h('td', { style:col('var(--t2)',false,true) }, fmt(calc.costoEqCIVA)),
                ),
                // Utilidad de los coches
                h('tr', { style:{ borderBottom:'.5px solid var(--b1)', background:'var(--green-bg,#f0fdf4)' } },
                  h('td', { style:colH('var(--t1)') }, 'Utilidad de los coches'),
                  ...pdata.map(({p,utilCoches})=>h('td', { key:p.id, style:col(utilCoches>=0?'var(--green)':'var(--red)',true,false) }, fmt(utilCoches))),
                  h('td', { style:col(calc.utilBruta>=0?'var(--green)':'var(--red)',true,true) }, fmt(calc.utilBruta)),
                ),
                // COSTOS DEL TRATO
                h('tr', { style:{ background:'var(--bg2)' } },
                  h('td', { colSpan:pdata.length+2, style:{ padding:'6px 20px', fontSize:10, fontWeight:600, color:'var(--t2)', letterSpacing:'.4px' } }, 'COSTOS DEL TRATO'),
                ),
                ...retActivos.map(r=>{
                  const tot=costoTrato(r);
                  return h('tr', { key:r.id, style:{ borderBottom:'.5px solid var(--b3)' } },
                    h('td', { style:{ padding:'9px 20px', color:'var(--t2)' } }, r.nombre, r.base.startsWith('%')?' ('+Number(r.valor||0)+'%)':''),
                    ...pdata.map(pd=>h('td', { key:pd.p.id, style:col('var(--red)',false,false) }, '−'+fmt(costoTratoPart(r,pd)))),
                    h('td', { style:col('var(--red)',false,true) }, '−'+fmt(tot)),
                  );
                }),
                ...fianzActivas.map(f=>{
                  const tot=costoTrato(f);
                  return h('tr', { key:f.id, style:{ borderBottom:'.5px solid var(--b3)' } },
                    h('td', { style:{ padding:'9px 20px', color:'var(--t2)' } }, f.nombre, f.base.startsWith('%')?' ('+Number(f.valor||0)+'%)':''),
                    ...pdata.map(pd=>h('td', { key:pd.p.id, style:col('var(--red)',false,false) }, '−'+fmt(costoTratoPart(f,pd)))),
                    h('td', { style:col('var(--red)',false,true) }, '−'+fmt(tot)),
                  );
                }),
                cot.ivaSelectivo !== false && h('tr', { style:{ borderBottom:'.5px solid var(--b1)' } },
                  h('td', { style:{ padding:'9px 20px', color:'var(--t2)' } }, 'IVA a utilidad ('+Math.round((cot.pctIvaUtil||.5)*100)+'%)'),
                  ...pdata.map(pd=>h('td', { key:pd.p.id, style:col('var(--green)',false,false) }, '+'+fmt(pd.ivaPartida))),
                  h('td', { style:col('var(--green)',false,true) }, '+'+fmt(calc.ivaAUtilidad)),
                ),
                // Utilidad neta
                h('tr', { style:{ background:'var(--blue-bg,#eff6ff)' } },
                  h('td', { style:colH('var(--t1)',14) }, 'Utilidad neta'),
                  ...pdata.map(pd=>{
                    const utilNeta=pd.utilCoches
                      - retActivos.reduce((s,r)=>s+costoTratoPart(r,pd),0)
                      - fianzActivas.reduce((s,f)=>s+costoTratoPart(f,pd),0)
                      + pd.ivaPartida;
                    return h('td', { key:pd.p.id, style:col(utilNeta>=0?'var(--blue)':'var(--red)',true,false) }, fmt(utilNeta));
                  }),
                  h('td', { style:col(calc.utilNeta>=0?'var(--blue)':'var(--red)',true,true) }, fmt(calc.utilNeta)),
                ),
                h('tr', { style:{ borderTop:'.5px solid var(--b1)' } },
                  h('td', { style:{ padding:'8px 20px', fontSize:12, color:'var(--t2)' } }, 'Margen neto s/costo'),
                  ...pdata.map(pd=>h('td', { key:pd.p.id, style:{ padding:'8px 12px', textAlign:'right' } })),
                  h('td', { style:{ padding:'8px 20px', textAlign:'right', fontSize:12, fontWeight:500, color:calc.margenNeto>=.2?'var(--green)':calc.margenNeto>=.1?'var(--amber)':'var(--red)' } }, pctS(calc.margenNeto)),
                ),
              ),
            ),
          ),
        );
      })(),
      // ── Desglose de IVA + % al SAT ──────────────────────────
      (() => { const ivaSel = cot.ivaSelectivo !== false; return h('div', { className:'card', style:{ marginBottom:12 } },
        h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 } },
          h('div', { style:{ fontSize:13, fontWeight:500 } }, 'Desglose de IVA'),
          h('label', { style:{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:12, color:'var(--t2)' } },
            h('input', { type:'checkbox', checked:ivaSel, onChange:e=>updCot({...cot, ivaSelectivo:e.target.checked}), style:{ width:18, height:18, cursor:'pointer' } }),
            h('span', null, 'IVA selectivo'),
          ),
        ),
        !ivaSel && h('div', { style:{ fontSize:11, color:'var(--t3)', marginBottom:10, padding:'8px 10px', background:'var(--bg2)', borderRadius:8 } }, 'IVA natural (16%): todo el IVA sobrante se paga al SAT.'),
        [['IVA cobrado al cliente',fmt(calc.ivaVenta),'var(--t1)',false,true],
         ['− IVA acreditable (costos)',fmt(calc.ivaAcreditable),'var(--t2)',false,true],
         ['IVA sobrante',fmt(calc.ivaSobrante),'var(--t1)',true,true],
         ['IVA pagado al SAT',fmt(calc.ivaAlSAT),'var(--t2)',false,true],
         ['IVA a utilidad',fmt(calc.ivaAUtilidad),'var(--green)',false,ivaSel]].filter(([,,,,show])=>show).map(([l,v,c,bold])=>
          h('div', { key:l, style:{ display:'flex', justifyContent:'space-between', fontSize:12, fontWeight:bold?600:400, padding:'7px 0', borderBottom:'.5px solid var(--b3)' } },
            h('span', { style:{ color:'var(--t2)' } }, l), h('span', { style:{ color:c, fontWeight:bold?600:500 } }, v),
          )
        ),
        ivaSel && h('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginTop:12 } },
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, '% al SAT'), h(NumInput, { value:Math.round((cot.pctIvaSat||.5)*100), onChange:v=>updCot({...cot,pctIvaSat:v/100,pctIvaUtil:1-v/100}), style:{ fontSize:12 } })),
          h('div', null, h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, '% a utilidad'), h(NumInput, { value:Math.round((cot.pctIvaUtil||.5)*100), onChange:v=>updCot({...cot,pctIvaUtil:v/100,pctIvaSat:1-v/100}), style:{ fontSize:12 } })),
        ),
      ); })(),
      h(NavButtons),
    ),

    // ══ 5. FINANZAS (Unitario) -- mismo id que Corrida financiera arriba,
    // se renderiza justo después, dentro de la misma sub-pestaña ══
    tab==='finanzas' && h('div', { style:{ marginTop:24, paddingTop:20, borderTop:'1px solid var(--b1)' } },
      h('div', { style:{ fontSize:13, fontWeight:600, marginBottom:14, color:'var(--t2)', textTransform:'uppercase', letterSpacing:'.4px' } }, 'Detalle unitario por partida'),
      activeParts.length===0
        ? h('div', { style:{ padding:20, color:'var(--t2)', fontSize:13 } }, 'No hay partidas activas con vehículos.')
        : activeParts.map(p => {
            const pi = parseInt(p.id.replace('P',''))-1, qty = p.cantidad||1;
            const vehUnit  = (p.costoMSMS||0);
            const eqUnit   = cot.equipo.filter(e=>e.usar).reduce((s,e)=>{ const c=(e.cnts&&e.cnts[pi])||0; return s+(e.costoConIVA||0)*c; },0);
            const costoUnit= vehUnit + eqUnit;
            // Costos del trato por unidad
            const ventaTotalCIVA = (() => {
              const eqSIVA = cot.equipo.filter(e=>e.usar).reduce((s,e)=>{ const c=(e.cnts&&e.cnts[pi])||0; return s+(e.llevaIVA?(e.costoConIVA||0)/(1+IVA):(e.costoConIVA||0))*c; },0)*qty;
              const vehSIVA = vehUnit*qty/(1+IVA), costoUSIVA = vehSIVA/qty+eqSIVA/qty;
              let pvUSIVA=0;
              if(p.modoPrecio==='Techo presupuestal') pvUSIVA=(p.techo||0)>0?(p.techo||0)/(1+IVA)/qty:costoUSIVA;
              else if(p.modoPrecio==='Utilidad deseada $') pvUSIVA=costoUSIVA+(p.utilidadDeseada||0);
              else pvUSIVA=costoUSIVA*(1+(p.utilidadPct||0));
              return pvUSIVA*qty*(1+IVA);
            })();
            const prop = calc.ventaTotal>0 ? ventaTotalCIVA/calc.ventaTotal : 1/activeParts.length;
            const costoTratoPU = (item) => {
              const val=Number(item.valor||0);
              let tot=0;
              if(item.base==='% sobre venta c/IVA') tot=ventaTotalCIVA*val/100;
              else if(item.base==='% sobre venta s/IVA') tot=ventaTotalCIVA/1.16*val/100;
              else if(item.base==='Monto fijo por unidad') tot=val*qty;
              else tot=calc.ventaTotal>0?calc.ventaTotal*(item.base==='% sobre venta c/IVA'?val/100:0)*prop:val*prop;
              return tot/qty;
            };
            const retActivos   = cot.retornos.filter(r=>r.activo);
            const fianzActivas = cot.fianzas.filter(f=>f.activo);
            const totalTratoUnit = [...retActivos,...fianzActivas].reduce((s,x)=>s+costoTratoPU(x),0);
            const ivaUnit = (calc.ivaAUtilidad*prop)/qty;
            // Precio de venta unitario
            const eqSIVA = cot.equipo.filter(e=>e.usar).reduce((s,e)=>{ const c=(e.cnts&&e.cnts[pi])||0; return s+(e.llevaIVA?(e.costoConIVA||0)/(1+IVA):(e.costoConIVA||0))*c; },0);
            const vehSIVA = vehUnit/(1+IVA), costoUSIVA2 = vehSIVA+eqSIVA;
            let pvUSIVA2=0;
            if(p.modoPrecio==='Techo presupuestal') pvUSIVA2=(p.techo||0)>0?(p.techo||0)/(1+IVA)/qty:costoUSIVA2;
            else if(p.modoPrecio==='Utilidad deseada $') pvUSIVA2=costoUSIVA2+(p.utilidadDeseada||0);
            else pvUSIVA2=costoUSIVA2*(1+(p.utilidadPct||0));
            const precioVentaUnit = pvUSIVA2*(1+IVA);
            const utilUnit = precioVentaUnit - costoUnit - totalTratoUnit + ivaUnit;
            const color = v => v>=0?'var(--green)':'var(--red)';
            const row = (label, val, c, bold, negativo) => h('div', { key:label,
              style:{ display:'flex', justifyContent:'space-between', padding: bold?'11px 0':'8px 0',
                borderBottom:'.5px solid var(--b3)', fontWeight:bold?600:400,
                background: bold?'var(--bg2)':'transparent', borderRadius: bold?'var(--r)':'0',
                paddingLeft: bold?8:0, paddingRight: bold?8:0, marginTop: bold?4:0 }},
              h('span', { style:{ color: bold?'var(--t1)':'var(--t2)', fontSize: bold?13:12 } }, label),
              h('span', { style:{ color: c||'var(--t1)', fontSize: bold?14:12, fontVariantNumeric:'tabular-nums' } },
                negativo ? '−'+fmt(Math.abs(val)) : fmt(val)
              ),
            );
            return h('div', { key:p.id, className:'card', style:{ marginBottom:12 } },
              h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom:12 } },
                h('div', { style:{ fontSize:13, fontWeight:600 } }, p.id,' · ',[p.marca,p.modelo,p.version].filter(Boolean).join(' ')||'Vehículo sin definir'),
                h('div', { style:{ fontSize:12, color:'var(--t2)' } }, qty,' unidad(es)'),
              ),
              row('Precio de venta unitario c/IVA', precioVentaUnit, 'var(--blue)', false, false),
              h('div', { style:{ height:8 } }),
              row('− Costo vehículo c/IVA', vehUnit, 'var(--t2)', false, true),
              row('− Equipo c/IVA', eqUnit, 'var(--t2)', false, true),
              ...retActivos.map(r => row('− '+r.nombre+(r.base.startsWith('%')?' ('+r.valor+'%)':''), costoTratoPU(r), 'var(--red)', false, true)),
              ...fianzActivas.map(f => row('− '+f.nombre+(f.base.startsWith('%')?' ('+f.valor+'%)':''), costoTratoPU(f), 'var(--red)', false, true)),
              cot.ivaSelectivo !== false && row('+ IVA a utilidad ('+Math.round((cot.pctIvaUtil||.5)*100)+'%)', ivaUnit, 'var(--green)', false, false),
              h('div', { style:{ height:4 } }),
              row('Utilidad neta por unidad', utilUnit, color(utilUnit), true, false),
              h('div', { style:{ display:'flex', gap:20, marginTop:12, paddingTop:10, borderTop:'.5px solid var(--b2)' } },
                h('div', null,
                  h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Margen neto s/costo'),
                  h('div', { style:{ fontSize:13, fontWeight:500, color:utilUnit/(costoUnit||1)>=.1?'var(--green)':'var(--amber)' } },
                    costoUnit>0 ? pctS(utilUnit/costoUnit) : '—'),
                ),
                h('div', null,
                  h('div', { style:{ fontSize:10, color:'var(--t2)', marginBottom:2 } }, 'Costo total por unidad'),
                  h('div', { style:{ fontSize:13, fontWeight:500 } }, fmt(costoUnit+totalTratoUnit)),
                ),
              ),
            );
          }),
      h(NavButtons),
    ),

    // ══ 6. AGENTE ══
    tab==='agente' && h('div', null,
      h('div', { className:'card' },
        h('div', { style:{ fontSize:14, fontWeight:500, marginBottom:4 } }, 'Agente cotizador · Claude'),
        h('div', { style:{ fontSize:12, color:'var(--t2)', marginBottom:12 } },
          project.name,' · ',calc.unidades,' vehículos · ',fmt(calc.ventaTotal),' · margen bruto ',pctS(calc.margen),' · NETA ',fmt(calc.utilNeta),
          cot.equipo.filter(e=>e.usar&&(e.est==='Estimado'||e.est==='Pendiente MSM')).length>0 && h('span', { style:{ color:'var(--amber)' } }, ' · ⚠ ',cot.equipo.filter(e=>e.usar&&(e.est==='Estimado'||e.est==='Pendiente MSM')).length,' costos sin confirmar'),
        ),
        h('div', { style:{ display:'flex', gap:8, marginBottom:10 } },
          h('input', { value:aiMsg, onChange:e=>setAiMsg(e.target.value), placeholder:'¿Cómo mejorar el margen? ¿Qué equipo falta?...', style:{ flex:1 }, onKeyDown:e=>e.key==='Enter'&&!e.shiftKey&&(e.preventDefault(),askAgent()) }),
          h('button', { className:'bp', onClick:askAgent, disabled:aiLoading }, aiLoading?'Consultando...':'Preguntar'),
        ),
        !aiResp&&!aiLoading && h('div', { style:{ display:'flex', gap:6, flexWrap:'wrap' } },
          ['¿Es suficiente el margen?','¿Qué equipo es estándar para una pickup patrulla?','Analiza los riesgos de esta cotización','¿Qué costos confirmar urgente?'].map(s=>
            h('button', { key:s, onClick:()=>setAiMsg(s), style:{ fontSize:11, padding:'5px 10px', color:'var(--blue)', border:'.5px solid var(--blue)33', borderRadius:10 } }, s)
          )
        ),
        aiResp && h('div', { style:{ marginTop:12, padding:14, background:'var(--bg2)', borderRadius:'var(--r)', fontSize:13, lineHeight:1.75, whiteSpace:'pre-wrap' } }, aiResp),
      ),
      h(NavButtons),
    ),
  );
}
