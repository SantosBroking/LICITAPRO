// LP-2027-PKG-02 — almacén Preview compartido para reservas/asignaciones.
// Exclusivamente localStorage. No Supabase, no producción.
import {inventoryFixtureData2027} from '../demo/fixtures_inventory2027.js';
import {getDemoState,setDemoState} from '../demo/client.js';

export const INVENTORY_PREVIEW_STORAGE_KEY='lp2027_pkg02_inventory_preview_v2';
const clone=v=>structuredClone(v);
const now=()=>new Date().toISOString();
export const projectSociety2027=p=>p?.company||p?.empresaLicitante||null;
export const projectLabel2027=p=>[p?.name||p?.id,p?.dependencia||p?.clienteNombre||'Cliente no capturado',projectSociety2027(p)||'Sociedad no capturada'].join(' · ');

function validPreviewState(x){return Array.isArray(x?.movements)&&Array.isArray(x?.reservations);}
function syncAssignedVehiclesIntoDemo(demo,preview){
  const active=(preview?.reservations||[]).filter(r=>r.status==='activa'&&r.kind==='asignacion'&&r.vehicleId&&r.projectId);
  for(const asg of active){
    const row=(demo?.tables?.vehicles||[]).find(v=>v.id===asg.vehicleId);
    if(row){
      row.project_id=asg.projectId;
      row.data={...(row.data||{}),projectId:asg.projectId};
      row.updated_at=asg.updatedAt||asg.createdAt||new Date().toISOString();
    }
  }
  return demo;
}
export function loadInventoryPreview2027(){
  const fixture=inventoryFixtureData2027();
  try{
    const demo=getDemoState();
    if(validPreviewState(demo?.meta?.pkg02InventoryPreview)) return clone(demo.meta.pkg02InventoryPreview);
    // Migración una sola vez desde la clave separada usada por la primera iteración.
    const raw=typeof localStorage!=='undefined'?localStorage.getItem(INVENTORY_PREVIEW_STORAGE_KEY):null;
    if(raw){
      const legacy=JSON.parse(raw);
      if(validPreviewState(legacy)){
        demo.meta={...(demo.meta||{}),pkg02InventoryPreview:clone(legacy)};
        setDemoState(syncAssignedVehiclesIntoDemo(demo,legacy));
        return clone(legacy);
      }
    }
  }catch(e){}
  return {movements:fixture.movements.map(clone),reservations:fixture.reservations.map(clone)};
}
export function saveInventoryPreview2027(state){
  const clean={movements:(state?.movements||[]).map(clone),reservations:(state?.reservations||[]).map(clone)};
  try{
    const demo=getDemoState();
    demo.meta={...(demo.meta||{}),pkg02InventoryPreview:clone(clean)};
    setDemoState(syncAssignedVehiclesIntoDemo(demo,clean));
  }catch(e){}
  // Compatibilidad temporal; la autoridad Preview ya es lp_demo_v1/meta.
  try{if(typeof localStorage!=='undefined')localStorage.setItem(INVENTORY_PREVIEW_STORAGE_KEY,JSON.stringify(clean));}catch(e){}
  try{if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('lp2027-inventory-preview-change',{detail:clean}));}catch(e){}
  return clean;
}
export function activeCommitmentForVehicle2027(state,vehicle){
  return (state?.reservations||[]).find(r=>r.status==='activa'&&(r.vehicleId===vehicle?.id||(vehicle?.vin&&r.vin===vehicle.vin)))||null;
}
export function effectiveProjectId2027(state,vehicle){
  const active=activeCommitmentForVehicle2027(state,vehicle);
  return active?.kind==='asignacion'?active.projectId:(vehicle?.projectId||null);
}
export function eligibleProjectsForVehicle2027(projects=[],vehicle,state){
  const currentId=effectiveProjectId2027(state,vehicle);
  const current=(projects||[]).find(p=>p.id===currentId);
  const currentSociety=projectSociety2027(current);
  return (projects||[]).filter(p=>{
    const s=projectSociety2027(p);
    if(!['BROKING','SATHRI'].includes(s)) return false;
    if(currentSociety&&s!==currentSociety) return false;
    return true;
  });
}
export function reserveVehiclePreview2027(state,vehicle,project,user){
  if(user?.role!=='admin') throw new Error('No autorizado');
  if(!vehicle||!project) throw new Error('Vehículo y proyecto requeridos');
  const existing=activeCommitmentForVehicle2027(state,vehicle);
  if(existing) throw new Error('La unidad ya tiene un compromiso activo');
  if(effectiveProjectId2027(state,vehicle)) throw new Error('La unidad ya está asociada a un proyecto y no puede reservarse como disponible');
  const sociedad=projectSociety2027(project);
  if(!['BROKING','SATHRI'].includes(sociedad)) throw new Error('Sociedad de proyecto no elegible');
  const row={id:'res-ui-'+Date.now(),kind:'reserva',status:'activa',sociedad,vehicleId:vehicle.id,vin:vehicle.vin||null,projectId:project.id,reason:'Reserva Preview',createdAt:now()};
  return saveInventoryPreview2027({...state,reservations:[...(state.reservations||[]),row]});
}
export function assignVehiclePreview2027(state,vehicle,project,user){
  if(user?.role!=='admin') throw new Error('No autorizado');
  if(!vehicle||!project) throw new Error('Vehículo y proyecto requeridos');
  const sociedad=projectSociety2027(project);
  if(!['BROKING','SATHRI'].includes(sociedad)) throw new Error('Sociedad de proyecto no elegible');
  const existing=activeCommitmentForVehicle2027(state,vehicle);
  const currentProjectId=effectiveProjectId2027(state,vehicle);
  if(existing?.kind==='asignacion'){
    if(existing.projectId===project.id) throw new Error('La unidad ya está asignada a este proyecto');
    throw new Error('Reasignación directa bloqueada: requiere autorización correspondiente');
  }
  if(currentProjectId&&currentProjectId!==project.id) throw new Error('Reasignación directa bloqueada: la unidad ya está asociada a otro proyecto');
  if(existing?.kind==='reserva'&&existing.projectId!==project.id) throw new Error('Conversión bloqueada: la reserva activa pertenece a otro proyecto');
  const op=existing?.kind==='reserva'?'conversion_reserva':'asignacion_inicial';
  const reservations=(state.reservations||[]).map(r=>existing&&r.id===existing.id?{...r,status:'convertida',updatedAt:now()}:r);
  const assignment={id:'asg-ui-'+Date.now(),kind:'asignacion',operation:op,status:'activa',sociedad,vehicleId:vehicle.id,vin:vehicle.vin||null,projectId:project.id,reason:op==='conversion_reserva'?'Conversión de reserva Preview':'Asignación inicial Preview',createdAt:now()};
  const movement={id:'mov-ui-'+Date.now(),kind:'comercial',operation:op,sociedad,vehicleId:vehicle.id,vin:vehicle.vin||null,projectId:project.id,originRef:vehicle.projectId||existing?.projectId||'Disponible',destinationRef:project.id,reason:assignment.reason,createdAt:now()};
  return saveInventoryPreview2027({...state,reservations:[...reservations,assignment],movements:[...(state.movements||[]),movement]});
}
export function moveVehiclePreview2027(state,vehicle,destination,user){
  if(user?.role!=='admin') throw new Error('No autorizado');
  const movement={id:'mov-ui-'+Date.now(),kind:'fisico',sociedad:'BROKING',vehicleId:vehicle.id,vin:vehicle.vin||null,originRef:vehicle.ubicacion||'Dato no disponible',destinationRef:destination||'Taller',reason:'Movimiento manual Preview',createdAt:now()};
  return saveInventoryPreview2027({...state,movements:[...(state.movements||[]),movement]});
}


export function materializeReceiptVehiclePreview2027({receiptId,sociedad='BROKING',location='Patio Demo',line={},originOcId=null}={}){
  if(!receiptId) throw new Error('receiptId requerido');
  const demo=getDemoState();
  const existing=(demo?.tables?.vehicles||[]).find(v=>v?.data?.receiptId===receiptId);
  if(existing) return clone(existing.data);
  const stamp=String(receiptId).replace(/[^a-zA-Z0-9]/g,'').slice(-10).toUpperCase();
  const id='demo-received-'+stamp.toLowerCase();
  const vin=line.vin||('DEMO-REC-'+stamp);
  const data={
    id,vin,marca:'Unidad recibida',modelo:line.concept||'Recepción Preview',version:'DEMO',ano:new Date().getFullYear(),
    color:'Dato no disponible',projectId:null,ubicacion:location,statusEntrega:'En agencia/planta',statusDocs:'Pendiente',
    receiptId,originOcId,sociedadRecepcion:sociedad,notas:'Unidad creada por recepción ficticia PKG-02'
  };
  demo.tables.vehicles.push({id,user_id:demo.tables.vehicles[0]?.user_id||'demo-workspace',project_id:null,data,updated_at:new Date().toISOString()});
  const preview=validPreviewState(demo?.meta?.pkg02InventoryPreview)?clone(demo.meta.pkg02InventoryPreview):loadInventoryPreview2027();
  const movement={id:'mov-receipt-'+stamp.toLowerCase(),kind:'fisico',sociedad,vehicleId:id,vin,originRef:'Proveedor',destinationRef:location,reason:'Recepción ficticia',referenceKind:'receipt',referenceId:receiptId,createdAt:new Date().toISOString()};
  if(!preview.movements.some(m=>m.referenceKind==='receipt'&&m.referenceId===receiptId)) preview.movements.push(movement);
  demo.meta={...(demo.meta||{}),pkg02InventoryPreview:clone(preview)};
  setDemoState(demo);
  try{if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('lp2027-receipt-vehicle-created',{detail:{vehicle:data,movement}}));}catch(e){}
  return clone(data);
}

export function mergeDemoReceiptVehicles2027(vehicles=[]){
  try{
    const demo=getDemoState();
    const byId=new Map((vehicles||[]).map(v=>[v.id,v]));
    for(const row of (demo?.tables?.vehicles||[])){
      const v=row?.data;
      if(v?.receiptId&&!byId.has(v.id)) byId.set(v.id,clone(v));
    }
    return [...byId.values()];
  }catch(e){ return vehicles||[]; }
}
