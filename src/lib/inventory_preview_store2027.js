// LP-2027-PKG-02 — almacén Preview compartido para reservas/asignaciones.
// Exclusivamente localStorage. No Supabase, no producción.
import {inventoryFixtureData2027} from '../demo/fixtures_inventory2027.js';

export const INVENTORY_PREVIEW_STORAGE_KEY='lp2027_pkg02_inventory_preview_v2';
const clone=v=>structuredClone(v);
const now=()=>new Date().toISOString();
export const projectSociety2027=p=>p?.company||p?.empresaLicitante||null;
export const projectLabel2027=p=>[p?.name||p?.id,p?.dependencia||p?.clienteNombre||'Cliente no capturado',projectSociety2027(p)||'Sociedad no capturada'].join(' · ');

export function loadInventoryPreview2027(){
  const fixture=inventoryFixtureData2027();
  try{
    const raw=localStorage.getItem(INVENTORY_PREVIEW_STORAGE_KEY);
    if(raw){
      const x=JSON.parse(raw);
      if(Array.isArray(x?.movements)&&Array.isArray(x?.reservations)) return x;
    }
  }catch(e){}
  return {movements:fixture.movements.map(clone),reservations:fixture.reservations.map(clone)};
}
export function saveInventoryPreview2027(state){
  const clean={movements:(state?.movements||[]).map(clone),reservations:(state?.reservations||[]).map(clone)};
  try{localStorage.setItem(INVENTORY_PREVIEW_STORAGE_KEY,JSON.stringify(clean));}catch(e){}
  try{window.dispatchEvent(new CustomEvent('lp2027-inventory-preview-change',{detail:clean}));}catch(e){}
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
