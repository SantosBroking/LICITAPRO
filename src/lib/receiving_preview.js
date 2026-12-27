// A receipt, its vehicle and its movements share one local commit. Demo only.
import {IS_DEMO} from './runtime.js';
import {getDemoState,setDemoState,getActiveDemoProfile} from '../demo/client.js';
import {supplyFixtureData2027} from '../demo/fixtures_supply2027.js';
import {loadInventoryPreview2027,activeCommitmentForVehicle2027} from './inventory_preview_store2027.js';
import {createDemoReceipts2027} from './receipts2027.js';
import {supplyRows2027} from './supply2027.js';
import {businessDate} from './business_dates.js';

export const supplyKey='lp2027_pkg02_supply_preview_v1';
export const orderKey=row=>JSON.stringify([row.source,row.projectId,row.oc.id||row.folio]);
export const operatingCompanies=['BROKING','SATHRI'];
export function loadSupply(demo=getDemoState()){
 if(demo.meta.supply)return demo.meta.supply;
 const raw=globalThis.localStorage?.getItem(supplyKey);
 if(raw){
  const legacy=JSON.parse(raw);
  if(!Array.isArray(legacy.receipts)||!Array.isArray(legacy.standalone))throw Error('Revisar respaldo local de compras');
  return legacy;
 }
 const seed=supplyFixtureData2027();
 return {standalone:seed.standalonePurchaseOrders,receipts:seed.receipts};
}
const clean=s=>String(s||'').trim();
export const canReceive=row=>!!row?.oc?.id&&row.pending>=1&&operatingCompanies.includes(row.sociedad)&&
 (row.source==='standalone'?['confirmada','en_expediente'].includes(row.state):['confirmada','en_expediente'].includes(row.oc.ocStateV2))&&
 row.oc.partidas?.some(l=>l.id&&l.vehiculo);
export function commitSupply(action,input,user){
 if(!IS_DEMO||!user?.id||user.role!=='admin'||user.active===false)throw Error('Sin autorización');
 const actor=getActiveDemoProfile();
 if(actor.id!==user.id||actor.role!=='admin'||!actor.active)throw Error('Actualiza tu sesión');
 const demo=getDemoState(),supply=loadSupply(demo),stock=loadInventoryPreview2027();
 const {standalone,receipts}=supply;
 const at=new Date().toISOString(),id=crypto.randomUUID(),sociedad=input.sociedad;
 const vehicles=demo.tables.vehicles;
 const save=reason=>{
  demo.meta.supply=supply;
  demo.meta.pkg02InventoryPreview=stock;
  setDemoState(demo,{source:'inventory',reason});
  globalThis.window?.dispatchEvent(new CustomEvent('lp2027-inventory-preview-change'));
  return structuredClone(supply);
 };
 if(action==='return'){
  const receipt=receipts.find(r=>r.id===input.id);
  if(!receipt||receipt.correctsReceiptId||receipts.some(r=>r.correctsReceiptId===input.id))throw Error('Recepción no disponible para devolución');
  if(!clean(input.reason))throw Error('Escribe el motivo de devolución');
  const v=vehicles.find(r=>r.data.receiptId===receipt.id)?.data;
  if(!v||v.archived||v.projectId||activeCommitmentForVehicle2027(stock,v))throw Error('La unidad debe estar disponible y vinculada a esta recepción');
  const reversal=createDemoReceipts2027(receipts).return(receipt.id,{...receipt,id,idempotencyKey:'return-'+receipt.id,
   movementKind:'correction',receivedAt:at,reason:clean(input.reason),actor:user.id,lines:receipt.lines.map(l=>({...l,qty:-l.qty}))},user);
  receipts.push(reversal);
  Object.assign(v,{archived:true,archivedAt:at,archivedBy:user.id,archivedReason:reversal.reason,returnedByReceipt:id});
  stock.movements.push({id,kind:'fisico',sociedad:receipt.sociedad,vehicleId:v.id,vin:v.vin,originRef:v.ubicacion,destinationRef:'Devolución a proveedor',reason:reversal.reason,referenceKind:'return',referenceId:id,createdAt:at});
  return save(reversal.reason);
 }
 if(!operatingCompanies.includes(sociedad))throw Error('Selecciona una sociedad operadora');
 if(action==='draft'){
  const qty=Number(input.quantity);
  if(!clean(input.supplier)||!clean(input.concept)||!Number.isSafeInteger(qty)||qty<1)throw Error('Completa proveedor, descripción y cantidad entera positiva');
  standalone.push({id,sociedad,project_id:null,folio:'OC-'+id.slice(0,8).toUpperCase(),fecha:businessDate(),status:'borrador',
    proveedor_nombre:clean(input.supplier),createdBy:user.id,partidas:[{id:id+'-1',cantidad:qty,vehiculo:clean(input.concept)}]});
  return save('Borrador de compra para inventario');
 }
 if(action!=='receive')throw Error('Operación inválida');
 const vin=clean(input.vin).toUpperCase(),location=clean(input.location),evidenceRef=clean(input.evidence);
 if(!vin||!location||!evidenceRef)throw Error('Captura VIN, ubicación y referencia de evidencia');
 if(vehicles.some(r=>clean(r.data.vin).toUpperCase()===vin))throw Error('VIN registrado previamente. Revisa el historial.');
 let row,line,remaining;
 if(input.order){
  const projects=demo.tables.projects.map(r=>r.data).filter(p=>!p.archived);
  row=supplyRows2027(projects,standalone,receipts,demo.tables.inbox_items).find(r=>orderKey(r)===input.order);
  if(!canReceive(row)||row.sociedad!==sociedad)throw Error('Se requiere una orden confirmada con unidades pendientes');
  const lines=row.oc.partidas.filter(l=>l.id&&l.id===input.lineId&&l.vehiculo);
  if(lines.length!==1)throw Error('Selecciona una partida de vehículo identificada');
  line=lines[0];
  const linked=receipts.filter(r=>row.source==='standalone'?r.standalonePurchaseOrderId===row.oc.id:r.originProjectId===row.projectId&&r.originOcId===row.oc.id);
  remaining=Number(line.cantidad)-linked.flatMap(r=>r.lines).filter(l=>l.lineRef===line.id).reduce((n,l)=>n+Number(l.qty),0);
  if(!(remaining>=1))throw Error('La partida ya está cubierta');
 }
 const concept=clean(line?.vehiculo||input.concept);
 if(!concept)throw Error('Indica el modelo recibido');
 const receipt=createDemoReceipts2027(receipts).register({id,sociedad,actor:user.id,idempotencyKey:'vin-'+vin,
  originKind:!row?'without_oc':row.projectId?'project_oc':'standalone_oc',
  originProjectId:row?.projectId||null,originOcId:row?.oc.id||null,standalonePurchaseOrderId:row?.source==='standalone'?row.oc.id:null,
  receivedAt:at,location,evidenceRef,lines:[{lineRef:line?.id||id,concept,qty:1,vin,pendingBefore:remaining}]},user);
 receipts.push(receipt);
 const data={id:'unit-'+id,vin,modelo:concept,projectId:null,ubicacion:location,statusEntrega:'En agencia/planta',statusDocs:'Pendiente',
  receiptId:id,originOcId:receipt.originOcId,sociedadRecepcion:sociedad};
 vehicles.push({id:data.id,user_id:'demo-workspace-lp2027',project_id:null,data,updated_at:at});
 stock.movements.push({id,kind:'fisico',sociedad,vehicleId:data.id,vin,originRef:'Proveedor',destinationRef:location,reason:'Recepción',referenceKind:'receipt',referenceId:id,createdAt:at});
 return save('Ingreso de unidad a inventario');
}
