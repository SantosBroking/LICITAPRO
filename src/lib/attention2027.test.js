import test from 'node:test';
import assert from 'node:assert/strict';
import {selectDateSignals,selectDocumentHealthSignals,selectCompanyDocSignals,selectUserDecisions,selectWaitingAuthorizations,selectStalledSignals,filterSignalsBySociety,selectTeamLoad,buildAttention2027,sortSignals} from './attention2027.js';
import { sanitizeProjectsForRole } from './data_sanitize.js';

const NOW='2027-06-15T12:00:00.000Z',DAY=86400000;
const day=n=>new Date(new Date(NOW).getTime()+n*DAY).toISOString().slice(0,10);
const stamp=n=>new Date(new Date(NOW).getTime()+n*DAY).toISOString();
const admin={name:'Santiago',email:'santiago@demo.local',role:'admin'};
const emp={name:'Eduardo',email:'eduardo@demo.local',role:'empleado'};

test('A1 positivo/negativo',()=>{assert.equal(selectDateSignals([{id:'p',status:'preparacion',fechaPropuesta:day(2)}],NOW).length,1);assert.equal(selectDateSignals([{id:'p',status:'preparacion',fechaPropuesta:day(10)}],NOW).length,0);});
test('A2 positivo/negativo',()=>{assert.ok(selectDocumentHealthSignals([{id:'p',status:'contrato',docs:[],cotizacion:{},ordenesCompra:[]}]).length>0);assert.equal(selectDocumentHealthSignals([{id:'p',status:'prospecto',docs:[{category:'Bases'}],cotizacion:{},ordenesCompra:[]}]).length,0);});
test('A3 positivo/negativo',()=>{assert.equal(selectCompanyDocSignals([{id:'c',name:'BROKING',baseDocs:[{id:'d',expirationDate:day(10)}]}],NOW).length,1);assert.equal(selectCompanyDocSignals([{id:'c',name:'BROKING',baseDocs:[{id:'d',expirationDate:day(40)}]}],NOW).length,0);});
test('D1 positivo/negativo',()=>{const i={id:'i',type:'aprobar_precio',status:'pendiente',assigned_to:admin.email,data:{accionSolicitada:'aprobar'}};assert.equal(selectUserDecisions([i],admin).length,1);assert.equal(selectUserDecisions([{...i,status:'cerrado'}],admin).length,0);});
test('D2 positivo/negativo y admin-only',()=>{const p={id:'p',firmas:[{id:'f',estatus:'en_firma',responsable:{nombre:'Thiago'}}],ordenesCompra:[]};assert.equal(selectWaitingAuthorizations([p],[],admin).length,1);assert.equal(selectWaitingAuthorizations([{...p,firmas:[{...p.firmas[0],estatus:'completado'}]}],[],admin).length,0);assert.equal(selectWaitingAuthorizations([p],[],emp).length,0);});
test('S1-S5 positivos/negativos',()=>{
  const s1={id:'i1',status:'cambios_solicitados',updated_at:stamp(-6),data:{}}; assert.ok(selectStalledSignals([], [s1], NOW).some(s=>s.id==='S1:i1')); assert.ok(!selectStalledSignals([], [{...s1,updated_at:stamp(-4)}], NOW).some(s=>s.id==='S1:i1'));
  const base={id:'p',status:'preparacion',activity:[{date:stamp(-15)}],firmas:[],ordenesCompra:[],docs:[],cotizacion:{}};
  const f={id:'f',estatus:'en_firma',fechaCreacion:day(-6),responsable:{nombre:'Eduardo'}}; assert.ok(selectStalledSignals([{...base,firmas:[f]}],[],NOW).some(s=>s.id==='S2:p:f')); assert.ok(!selectStalledSignals([{...base,firmas:[{...f,fechaCreacion:day(-4)}]}],[],NOW).some(s=>s.id==='S2:p:f'));
  assert.ok(selectStalledSignals([{...base,fechaPropuesta:day(-1)}],[],NOW).some(s=>s.id==='S3:p:fechaPropuesta')); assert.ok(!selectStalledSignals([{...base,status:'presentada',fechaPropuesta:day(-1)}],[],NOW).some(s=>s.id==='S3:p:fechaPropuesta'));
  assert.ok(selectStalledSignals([base],[],NOW).some(s=>s.id==='S4:p')); assert.ok(!selectStalledSignals([{...base,activity:[{date:stamp(-10)}]}],[],NOW).some(s=>s.id==='S4:p'));
  const oc={id:'oc',folio:'OC',fecha:day(-6),requiereFirma:true,estadoOperativo:'emitida'}; const inbox={id:'io',project_id:'p',status:'pendiente',type:'firma_documento',data:{ocId:'oc',firmaStatus:'pendiente_firma'}};
  assert.ok(selectStalledSignals([{...base,activity:[],ordenesCompra:[oc]}],[inbox],NOW).some(s=>s.id==='S5:p:oc')); assert.ok(!selectStalledSignals([{...base,activity:[],ordenesCompra:[{...oc,fecha:day(-4)}]}],[inbox],NOW).some(s=>s.id==='S5:p:oc'));
});
test('S4 no infiere estancamiento si activity está vacío',()=>assert.ok(!selectStalledSignals([{id:'p',status:'preparacion',activity:[],firmas:[],ordenesCompra:[]}],[],NOW).some(s=>s.id==='S4:p')));
test('selectores no mutan entradas congeladas',()=>{const p=Object.freeze({id:'p',status:'preparacion',fechaPropuesta:day(2),activity:Object.freeze([]),firmas:Object.freeze([]),ordenesCompra:Object.freeze([]),docs:Object.freeze([]),cotizacion:Object.freeze({})});assert.doesNotThrow(()=>buildAttention2027({projects:Object.freeze([p]),companies:Object.freeze([]),inboxItems:Object.freeze([]),profiles:Object.freeze([]),user:emp,now:NOW}));});
test('seguridad: empleado no transporta estratégicos',()=>{const raw=[{id:'p',name:'P',status:'preparacion',responsable:'Eduardo',montoEstimado:100,utilidadDeseada:987654321,retornos:{secreto:'RETORNO-OCULTO'},cotizacion:{utilidadDeseada:123456789,partidas:[]},docs:[],firmas:[],activity:[],ordenesCompra:[]}];const safe=sanitizeProjectsForRole(raw,emp);const out=buildAttention2027({projects:safe,user:emp,now:NOW});const t=JSON.stringify(out);for(const x of ['987654321','123456789','RETORNO-OCULTO','utilidadDeseada','retornos'])assert.ok(!t.includes(x));assert.equal(out.team.length,0);});
test('sociedad y No identificado',()=>{const sigs=[{id:'b',society:'BROKING'},{id:'s',society:'SATHRI'},{id:'u',society:null}];assert.deepEqual(filterSignalsBySociety(sigs,'BROKING').map(x=>x.id),['b']);assert.equal(filterSignalsBySociety(sigs,'Global').length,3);const rows=selectTeamLoad([{id:'p',responsable:'Persona X',firmas:[]}],[],[{name:'Santiago',email:'s@demo.local'}]);assert.equal(rows.find(r=>r.person==='No identificado').projects,1);});
test('prioridad: severidad, vencido, fecha, prioridad inbox',()=>{const s=sortSignals([{id:'low',severity:'medium'},{id:'urgent',severity:'critical',dueDate:day(2),inboxPriority:'urgente'},{id:'expired',severity:'critical',dueDate:day(-1),inboxPriority:'baja'}],NOW);assert.deepEqual(s.map(x=>x.id),['expired','urgent','low']);});
