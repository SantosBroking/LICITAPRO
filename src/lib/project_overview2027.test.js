import test from 'node:test';
import assert from 'node:assert/strict';
import { newCotizacion } from './calc.js';
import { buildCcPendientes2027,buildProjectOverview2027,PROJECT_DATA_UNAVAILABLE } from './project_overview2027.js';

const employee={role:'empleado',name:'Eduardo',email:'eduardo@demo.local'};
const admin={role:'admin',name:'Santiago',email:'santiago@demo.local'};

function legacyCc(project,ocContext){
  const ccOCs=project.ordenesCompra||[];
  const signed=o=>['firmada','archivada_expediente','cancelada'].includes(o.estadoOperativo);
  const sin=ccOCs.filter(o=>!signed(o)&&o.estadoOperativo!=='en_firma');
  const firma=ccOCs.filter(o=>o.estadoOperativo==='en_firma');
  const cot=project.cotizacion||{};
  const hay=(cot.partidas||[]).some(p=>p.activo&&(p.cantidad||0)>0)||(cot.equipo||[]).some(e=>e.usar)||(cot.servicios||[]).some(s=>s.usar);
  const out=[];
  if(!project.dependencia)out.push({t:'Sin cliente / dependencia asignada.',nivel:'aviso'});
  if(!project.company)out.push({t:'Sin empresa operadora asignada.',nivel:'aviso'});
  if(!project.responsable)out.push({t:'Sin responsable asignado.',nivel:'aviso'});
  if(!hay)out.push({t:'Aún no hay partidas, equipo ni servicios capturados en la cotización.',nivel:'aviso'});
  if(hay&&ccOCs.length===0)out.push({t:'Hay cotización capturada pero todavía no se genera ninguna orden de compra.',nivel:'aviso'});
  if(sin.length)out.push({t:sin.length+' orden(es) de compra sin cerrar: envíalas a firma o márcalas en expediente.',nivel:'aviso'});
  if(firma.length)out.push({t:firma.length+' orden(es) de compra esperando firma.',nivel:'info'});
  return out;
}

test('ccPendientes extraído conserva condiciones/textos del bloque legacy para estados directos',()=>{
 const cot=newCotizacion('C'); cot.partidas[0].activo=true;cot.partidas[0].cantidad=2;
 const p={id:'p',cotizacion:cot,ordenesCompra:[{id:'a',estadoOperativo:'emitida'},{id:'b',estadoOperativo:'en_firma'}]};
 assert.deepEqual(buildCcPendientes2027(p,{ocContext:{projectFirmas:[],inboxItems:[]}}),legacyCc(p,{}));
});

test('cantidades solo usan fuentes existentes y detectan discrepancia acta/status',()=>{
 const cot=newCotizacion('C');cot.partidas[0].activo=true;cot.partidas[0].cantidad=4;
 const p={id:'p',company:'BROKING',dependencia:'Cliente',responsable:'Eduardo',status:'entrega',cotizacion:cot,ordenesCompra:[],docs:[]};
 const vehicles=[
  {id:'1',projectId:'p',statusEntrega:'Entregada',actaEntrega:null},
  {id:'2',projectId:'p',statusEntrega:'Cobrada',actaEntrega:{fechaEntrega:'2026-12-01'}},
  {id:'3',projectId:'p',statusEntrega:'En armadora',actaEntrega:{fechaEntrega:'2026-12-02'}},
  {id:'4',projectId:'p',statusEntrega:'En agencia/planta'},
 ];
 const r=buildProjectOverview2027(p,{vehicles,inboxItems:[]},employee,{now:new Date('2026-12-13T12:00:00Z')});
 assert.equal(r.quantities.offered.value,4);
 assert.match(r.quantities.offered.source,/en cotización, no contratada/);
 assert.equal(r.quantities.received.value,PROJECT_DATA_UNAVAILABLE);
 assert.equal(r.quantities.assigned.value,4);
 assert.equal(r.quantities.deliveredByStatus.value,2);
 assert.equal(r.quantities.withDeliveryAct.value,2);
 assert.equal(r.quantities.discrepancies.deliveredWithoutActa,1);
 assert.equal(r.quantities.discrepancies.actaWithoutDelivered,1);
 assert.equal(r.operationalProgress.value,'2 de 4 con acta de entrega');
 assert.equal(JSON.stringify(r).includes('%'),false);
});

test('sin denominador confiable no crea fracción',()=>{
 const p={id:'p',company:'BROKING',status:'prospecto',cotizacion:newCotizacion('C')};
 const r=buildProjectOverview2027(p,{vehicles:[],inboxItems:[]},employee,{now:new Date('2026-12-13')});
 assert.equal(r.operationalProgress.value,PROJECT_DATA_UNAVAILABLE);
});

test('empleado no recibe economía ni DF-001',()=>{
 const p={id:'p',company:'BROKING',status:'prospecto',cotizacion:newCotizacion('C')};
 const inbox=[{id:'a',project_id:'p',type:'aprobar_oferta',status:'pendiente',assigned_to:'eduardo@demo.local',data:{quoteUid:'q',versionNumber:1}}];
 const r=buildProjectOverview2027(p,{vehicles:[],inboxItems:inbox},employee,{now:new Date('2026-12-13')});
 assert.equal(r.economy,null);
 assert.equal(r.authorizations.df001,null);
 assert.equal(r.authorizations.assignedInbox.length,0);
});

test('admin recibe economía con fuentes, nunca flujo inventado',()=>{
 const p={id:'p',company:'BROKING',status:'prospecto',cotizacion:newCotizacion('C'),ordenesCompra:[{partidas:[{precioUnit:10,cantidad:2}]}]};
 const r=buildProjectOverview2027(p,{vehicles:[],inboxItems:[]},admin,{now:new Date('2026-12-13')});
 assert.equal(r.economy.purchaseOrdersTotal.value,20);
 assert.match(r.economy.purchaseOrdersTotal.source,/ccTotalOCs/);
 assert.equal(r.economy.flow.value,null);
 assert.equal(r.economy.flow.source,'pendiente F08 / DF-004');
});
