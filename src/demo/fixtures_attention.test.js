import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDemoState } from './fixtures.js';
import { buildAttention2027, WORK_BUCKETS } from '../lib/attention2027.js';
import { canView, sanitizeProjectTab } from '../lib/permissions.js';
import { calcCotizacion } from '../lib/calc.js';
import { sanitizeCotizacionForRole } from '../lib/data_sanitize.js';
import { participationAuthorizationState2027, offerAuthorizationState2027, presentationRecorded2027 } from '../lib/authorization_workflow2027.js';

test('DEV-002 iteración 2 conserva cobertura de los seis perfiles originales y agrega admin ficticio externo',()=>{
  const state=createInitialDemoState();
  const projects=state.tables.projects.map(r=>r.data),companies=state.tables.companies.map(r=>r.data),inbox=state.tables.inbox_items,profiles=state.tables.user_profiles;
  const originalIds=['demo-santiago','demo-thiago','demo-mau','demo-eduardo','demo-mauricio','demo-victoria'];
  originalIds.forEach(id=>assert.ok(profiles.some(p=>p.id===id),'falta perfil original '+id));
  assert.ok(profiles.some(p=>p.id==='demo-otro-admin'),'falta admin ficticio externo al registro');
  const admin={...profiles.find(p=>p.name==='Santiago')};
  const a=buildAttention2027({projects,companies,inboxItems:inbox,profiles,user:admin});
  for(const prefix of ['A1:','A2:','A3:','D1:','D2:','S1:','S3:']) assert.ok(a.signals.some(s=>s.id.startsWith(prefix)),prefix+' no visible');
  assert.ok(!a.signals.some(s=>s.id.startsWith('S4:')||s.id.startsWith('S5:')),'persisten reglas de tiempo removidas');
  for(const profile of profiles){
    const q=buildAttention2027({projects,companies,inboxItems:inbox,profiles,user:profile}).work;
    for(const bucket of WORK_BUCKETS) assert.ok(q.buckets[bucket].length>0,profile.name+' sin '+bucket);
    assert.equal(new Set(q.items.map(i=>i.key)).size,q.items.length,profile.name+' tiene asuntos duplicados');
    q.items.forEach(i=>{
      assert.ok(i.action?.view,profile.name+' sin destino en '+i.key);
      if(i.action.view==='project_detail') assert.equal(sanitizeProjectTab(i.action.projTab,profile),i.action.projTab);
      else assert.equal(canView(i.action.view,profile),true,profile.name+' no puede abrir '+i.action.view);
    });
  }
  for(const type of ['Licitación pública','Venta privada','Compra interna','Otro','']) assert.ok(projects.some(p=>(p.tipoOperacion||'')===type),'falta tipoOperacion '+type);
  const awarded=new Set(['ganada','contrato','entrega','facturado']);
  const awardedIds=new Set(projects.filter(p=>awarded.has(p.status)).map(p=>p.id));
  const awardedVehicles=state.tables.vehicles.map(r=>r.data).filter(v=>awardedIds.has(v.projectId));
  assert.ok(awardedVehicles.some(v=>v.actaEntrega?.fechaEntrega),'falta entrega con acta');
  assert.ok(awardedVehicles.some(v=>!v.actaEntrega?.fechaEntrega),'falta entrega pendiente');
  assert.ok(projects.some(p=>p.status==='preparacion'&&p.fechaPropuesta),'falta fecha vencida sin avance');
  assert.equal(state.tables.vehicles.length,20);
  assert.ok(!JSON.stringify(state).includes('santiago@brokingroup.com'));
});


test('DEV-003A fixtures incluyen dos cotizaciones independientes válidas y casos de vínculo/bloqueo',()=>{
  const state=createInitialDemoState();
  const quotes=state.tables.quotes_standalone||[];
  const projects=state.tables.projects.map(r=>r.data);
  assert.equal(quotes.length,2);
  assert.deepEqual(new Set(quotes.map(q=>q.sociedad)),new Set(['BROKING','SATHRI']));
  quotes.forEach(q=>{
    assert.match(q.cotizacion.folio,/^COT-\d{4}-\d{3}$/);
    const calc=calcCotizacion(q.cotizacion);
    assert.ok(Number.isFinite(calc.ventaTotal));
    assert.ok(calc.unidades>0);
  });
  assert.ok(projects.some(p=>!p.cotizacion||(!p.cotizacion.folio&&!(p.cotizacion.partidas||[]).some(x=>x.activo&&Number(x.cantidad)>0))),'falta proyecto sin cotización');
  assert.ok(projects.some(p=>p.cotizacion?.folio),'falta proyecto con cotización');
  assert.ok(projects.some(p=>!p.tipoOperacion),'falta histórico Sin tipo');
});

test('CotizacionOperativa conserva el acceso existente del empleado sin campos estratégicos',()=>{
  const state=createInitialDemoState();
  const raw=state.tables.projects.find(r=>r.id==='demo-broking-01').data.cotizacion;
  const employee=state.tables.user_profiles.find(p=>p.id==='demo-mauricio');
  const safe=sanitizeCotizacionForRole(raw,employee);
  const rawP=raw.partidas[0],safeP=safe.partidas[0];
  // Acceso vigente antes de 003A: costos de proveedor/precios propuestos sí están abiertos.
  assert.equal(safeP.costoMSMS,rawP.costoMSMS);
  assert.equal(safeP.precioLista,rawP.precioLista);
  // Campos estratégicos siguen cerrados.
  assert.equal(safeP.utilidadDeseada,undefined);
  assert.equal(safeP.utilidadPct,undefined);
  assert.equal(safe.retornos,undefined);
  assert.equal(safe.fianzas,undefined);
});


test('DEV-003B fixtures incluyen V1/V2 standalone, V1 proyecto y cambio vivo de catálogo/empresa sin alterar snapshots',()=>{
  const state=createInitialDemoState();
  const versions=state.tables.quote_versions||[];
  assert.ok(versions.length>=8);
  const standalone=state.tables.quotes_standalone.find(q=>q.id==='demo-standalone-broking');
  assert.equal(standalone.cotizacion.quoteUid,'11111111-1111-4111-8111-111111111111');
  assert.equal(standalone.cotizacion.partidas[0].cantidad,4);
  const sv=versions.filter(v=>v.quoteUid===standalone.cotizacion.quoteUid).sort((a,b)=>a.number-b.number);
  assert.deepEqual(sv.map(v=>v.number),[1,2]);
  assert.equal(sv[1].basedOn,1);
  assert.equal(sv[1].snapshot.cot.partidas[0].cantidad,3);
  assert.equal(sv[1].states.authorization,'no_iniciada');
  assert.equal(sv[1].states.presented,false);
  assert.match(sv[0].snapshot.pdfClienteHtml,/BROKING DEMO ORIGINAL/);
  assert.doesNotMatch(sv[0].snapshot.pdfClienteHtml,/VIVO MODIFICADO/);
  assert.equal(sv[0].snapshot.pdfContext.catalogEntries[0].nom,'Equipo congelado original');
  assert.equal(state.tables.config[0].data.customProducts[0].nom,'Equipo vivo MODIFICADO');
  assert.equal(state.tables.companies.find(r=>r.data.name==='BROKING').data.nombreComercial,'BROKING DEMO VIVO MODIFICADO');
  const project=state.tables.projects.find(r=>r.id==='demo-broking-01').data;
  const pv=versions.filter(v=>v.quoteUid===project.cotizacion.quoteUid);
  assert.equal(pv.length,1); assert.equal(pv[0].number,1);
});


test('DEV-003C fixtures cubren A/B/C, ciclo sustituido y operaciones sin regla',()=>{
  const state=createInitialDemoState();
  const inbox=state.tables.inbox_items,projects=state.tables.projects.map(r=>r.data);
  const a=projects.find(p=>p.id==='demo-broking-01');
  const b=projects.find(p=>p.id==='demo-delta-01');
  const c=projects.find(p=>p.id==='demo-sathri-01');
  assert.equal(participationAuthorizationState2027(a.id,inbox).state,'pendiente');
  assert.equal(participationAuthorizationState2027(b.id,inbox).state,'autorizada');
  assert.equal(offerAuthorizationState2027(b.cotizacion.quoteUid,1,inbox).state,'devuelta');
  const b2=offerAuthorizationState2027(b.cotizacion.quoteUid,2,inbox);
  assert.equal(b2.state,'en_aprobacion'); assert.deepEqual(b2.missing,['Thiago']);
  assert.equal(participationAuthorizationState2027(c.id,inbox).state,'autorizada');
  assert.equal(offerAuthorizationState2027(c.cotizacion.quoteUid,2,inbox).state,'sustituida');
  const c3=offerAuthorizationState2027(c.cotizacion.quoteUid,3,inbox);
  assert.equal(c3.state,'autorizada_para_presentacion');
  const v3=state.tables.quote_versions.find(v=>v.quoteUid===c.cotizacion.quoteUid&&v.number===3);
  assert.equal(presentationRecorded2027(c,c.cotizacion.quoteUid,3,v3.integrity),true);
  assert.equal(projects.find(p=>p.id==='demo-privada-01').tipoOperacion,'Venta privada');
  assert.ok(state.tables.quotes_standalone.some(q=>q.id==='demo-standalone-broking'));
});
