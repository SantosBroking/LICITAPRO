// LP-2027-PKG-02 — contrato compartido DEV-005/DEV-006.
// Módulo puro. No persiste, no llama red, no modifica fuentes legacy.

export const SUPPLY_DATA_UNAVAILABLE='Dato no disponible';
export const SUPPLY_UNRELIABLE_MATCH='sin correspondencia confiable';

const num=v=>Number.isFinite(Number(v))?Number(v):0;
const stamp=(value,source,asOf=null)=>({value,source,asOf});
const unavailable=(source=SUPPLY_DATA_UNAVAILABLE)=>({value:SUPPLY_DATA_UNAVAILABLE,source,asOf:null});

function exactIdentity(row={}){
  const id=row.identity??row.catalogId??row.catalog_id??row.vehicleId??row.vehicle_id??row.vin??row.serial??row.stockItemId??row.stock_item_id??null;
  return id===undefined||id===null||String(id).trim()===''?null:String(id);
}

function normalizeCategory(value){
  const v=String(value||'').toLowerCase();
  if(['vehiculo','vehículos','vehiculos','vehicle','vehicles'].includes(v))return 'vehiculos';
  if(['equipo','equipamiento','equipment'].includes(v))return 'equipamiento';
  if(['producto','productos','product','products'].includes(v))return 'productos';
  if(['servicio','servicios','service','services'].includes(v))return 'servicios';
  if(['traslado','traslados','transfer','transfers'].includes(v))return 'traslados';
  if(['otro','otros','other'].includes(v))return 'otros';
  return value||null;
}

function quoteNeeds(project={}){
  const cot=project.cotizacion||{};
  const out=[];
  for(const p of cot.partidas||[]) if(p?.activo&&num(p.cantidad)>0) out.push({
    category:'vehiculos',identity:exactIdentity(p),offered:num(p.cantidad),
    source:'project.cotizacion.partidas activas',asOf:project.updated_at||project.updatedAt||null,
  });
  for(const e of cot.equipo||[]) if(e?.usar&&num(e.cantidad||1)>0) out.push({
    category:'equipamiento',identity:exactIdentity(e),offered:num(e.cantidad||1),
    source:'project.cotizacion.equipo activo',asOf:project.updated_at||project.updatedAt||null,
  });
  for(const s of cot.servicios||[]) if(s?.usar&&num(s.cantidad||1)>0) out.push({
    category:'servicios',identity:exactIdentity(s),offered:num(s.cantidad||1),
    source:'project.cotizacion.servicios activos',asOf:project.updated_at||project.updatedAt||null,
  });
  return out;
}

function normalizeNeed(row={}){
  const contracted=row.contracted==null?null:
    (typeof row.contracted==='object'?row.contracted:stamp(num(row.contracted),row.contractedSource||'deps.needs.contracted',row.asOf||null));
  return {
    category:normalizeCategory(row.category),
    identity:exactIdentity(row),
    offered:typeof row.offered==='object'?row.offered:stamp(num(row.offered),row.source||'deps.needs',row.asOf||null),
    contracted,
  };
}

function eventQty(rows,category,identity,field){
  if(!identity)return unavailable(SUPPLY_UNRELIABLE_MATCH);
  const matches=(rows||[]).filter(r=>normalizeCategory(r.category)===category&&exactIdentity(r)===identity);
  return stamp(matches.reduce((s,r)=>s+num(r[field]??r.qty??r.quantity),0),
    matches.length?('identificador exacto: '+identity):'sin registros coincidentes',null);
}

export function getProjectSupplyState(project={},deps={}){
  const needs=(deps.needs||quoteNeeds(project)).map(normalizeNeed);
  const byCategory={};
  for(const n of needs){
    if(!n.category)continue;
    const purchased=eventQty(deps.purchases,n.category,n.identity,'purchased');
    const received=n.category==='servicios'?unavailable('servicios no tienen existencias'):eventQty(deps.receipts,n.category,n.identity,'received');
    const assigned=n.category==='servicios'?unavailable('servicios no tienen existencias'):eventQty(deps.assignments,n.category,n.identity,'assigned');
    const delivered=eventQty(deps.deliveries,n.category,n.identity,'delivered');
    let pending=unavailable('cantidad contratada no disponible');
    if(n.contracted&&n.contracted.value!==SUPPLY_DATA_UNAVAILABLE){
      const committed=(purchased.value===SUPPLY_DATA_UNAVAILABLE?0:num(purchased.value))+(assigned.value===SUPPLY_DATA_UNAVAILABLE?0:num(assigned.value));
      pending=stamp(Math.max(0,num(n.contracted.value)-committed),'contratada - comprada - asignada',n.contracted.asOf||null);
    }
    const row={
      identity:n.identity||SUPPLY_UNRELIABLE_MATCH,
      offered:n.offered,
      contracted:n.contracted,
      purchased,received,assigned,delivered,pending,
    };
    (byCategory[n.category]||(byCategory[n.category]=[])).push(row);
  }
  return byCategory;
}

function stripCosts(row={}){
  const out={...row};
  for(const k of ['cost','coste','costo','precio','precioUnit','precioTotal','amount','monto','total']) delete out[k];
  return out;
}

export function getStock(filters={},deps={},user={}){
  let rows=[...(deps.stock||[])];
  if(filters.sociedad)rows=rows.filter(r=>r.sociedad===filters.sociedad);
  if(filters.tipo)rows=rows.filter(r=>r.tipo===filters.tipo);
  if(filters.disponibilidad)rows=rows.filter(r=>r.disponibilidad===filters.disponibilidad);
  if(filters.ubicacion)rows=rows.filter(r=>r.ubicacion===filters.ubicacion);
  if(filters.proyecto)rows=rows.filter(r=>(r.projectId||r.project_id)===filters.proyecto);
  if(user?.role!=='admin')rows=rows.map(stripCosts);
  return rows;
}

export const SUPPLY_REPOSITORY_CONTRACTS=Object.freeze({
  purchase_store2027:Object.freeze(['list','get','create']),
  receipts2027:Object.freeze(['list','register','correct','return']),
  inventory_ledger2027:Object.freeze(['list','append']),
  reservations2027:Object.freeze(['list','reserve','release','assign','reassign']),
});
