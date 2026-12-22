import test from 'node:test';
import assert from 'node:assert/strict';
import { getProjectCommercialState,getProjectEconomicSources } from './contracts2027.js';
import { newCotizacion } from './calc.js';

const admin={role:'admin',email:'santiago@demo.local'};
const employee={role:'empleado',email:'mauricio@demo.local'};
const cot=newCotizacion('COT-1');
cot.quoteUid='q1';
Object.assign(cot.partidas[0],{activo:true,cantidad:2,costoMSMS:100,utilidadDeseada:20});
const project={
  id:'p1',company:'BROKING',updated_at:'2026-12-13T10:00:00Z',
  cotizacion:cot,
  ordenesCompra:[{partidas:[{precioUnit:50,cantidad:3}]}],
  activity:[{tipo:'oferta_presentada',quoteUid:'q1',versionNumber:1,versionIntegrity:'h1'}],
};
const version={quoteUid:'q1',number:1,integrity:'h1',frozenAt:'2026-12-12T10:00:00Z',snapshot:{calc:{ventaTotal:999,ventaSIVA:800,ivaVenta:199,costoTotalCIVA:600,utilBruta:399,utilNeta:350,margen:.4,margenNeto:.35,unidades:2}}};
const deps={
  user:admin,
  quoteStore:{list:()=>({ok:true,data:[]})},
  quoteVersions:{list:(u,uid)=>({ok:true,data:uid==='q1'?[version]:[]})},
  inboxItems:[
    {id:'part',type:'autorizar_participacion',status:'aprobado',project_id:'p1',created_at:'2026-12-10T00:00:00Z'},
    {id:'mau',type:'validar_oferta_financiera',status:'aprobado',project_id:'p1',assigned_to:'mau@demo.local',data:{quoteUid:'q1',versionNumber:1,versionIntegrity:'h1',authorizationCycleId:'c1',authorizationCycleStartedAt:'2026-12-11T00:00:00Z'}},
  ],
  vehicles:[{id:'v1',projectId:'p1',facturaAgencia:{folio:'F1',total:116,statusPago:'Pagada',fecha:'2026-12-13'}}],
};

test('contrato comercial devuelve la forma documentada y selectedOffer permanece null',()=>{
  const r=getProjectCommercialState(project,deps);
  assert.equal(r.participation,'autorizada');
  assert.equal(r.selectedOffer,null);
  assert.equal(r.quotes.length,1);
  assert.equal(r.quotes[0].quoteUid,'q1');
  assert.equal(r.quotes[0].folio,'COT-1');
  assert.equal(r.quotes[0].sociedad,'BROKING');
  assert.equal(r.quotes[0].linked,true);
  assert.equal(r.quotes[0].latestVersion.number,1);
  assert.equal(typeof r.quotes[0].offerState.state,'string');
  assert.equal(r.quotes[0].presented,true);
  assert.ok(Array.isArray(r.pendingAuthorizations));
});

test('contrato económico devuelve null a empleado',()=>{
  assert.equal(getProjectEconomicSources(project,deps,employee),null);
});

test('contrato económico solo expone cifras existentes con fuente y fecha',()=>{
  const r=getProjectEconomicSources(project,deps,admin);
  assert.equal(r.currentQuote.ventaTotal.source,'calcCotizacion(project.cotizacion).ventaTotal');
  assert.equal(r.currentQuote.ventaTotal.asOf,project.updated_at);
  assert.equal(r.frozenOffer.versionNumber,1);
  assert.equal(r.frozenOffer.values.ventaTotal.value,999);
  assert.equal(r.frozenOffer.values.ventaTotal.source,'quote_version.snapshot.calc.ventaTotal');
  assert.equal(r.purchaseOrdersTotal.value,150);
  assert.equal(r.billing.agencia.total.value,116);
  assert.equal(r.billing.agencia.paid.value,1);
  assert.deepEqual(r.flow,{value:null,source:'pendiente F08 / DF-004',asOf:null});
});
