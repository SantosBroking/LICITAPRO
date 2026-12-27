import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAttention2027} from './attention2027.js';
import {operationsModel,financeSummary,matches,projectRow} from './operations.js';
import {writeResponse} from './write_response.js';
const user={id:'demo-santiago',email:'santiago@demo.local',name:'Santiago',role:'admin'};
const now='2027-03-01T16:00:00Z';
const p={id:'p',company:'BROKING',status:'preparacion',name:'Almacén',responsable:user.name,folioProyecto:'AB-42',historicalNamesV2:['Proyecto antiguo']};
const model=(projects,inboxItems=[],vehicles=[])=>{
 const a=buildAttention2027({projects,inboxItems,user,now});
 return operationsModel({projects,vehicles,inboxItems,signals:a.signals,work:a.work.items,user,now});
};
test('Una fecha atrasada genera un solo asunto, se descartan hitos cumplidos y se incluyen los días 8 a 30',()=>{
 const m=model([{...p,status:'aclaraciones',fechaAclaraciones:'2027-02-25',fechaPropuesta:'2027-02-28',fechaFallo:'2027-03-31',fechaContrato:'2027-04-01'}]);
 assert.deepEqual(m.agenda.map(s=>s.days),[-1,30]);
 assert.equal(m.agenda[0].kind,'stalled');
 assert.ok(m.agenda[0].mine);
});
test('Una decisión personal y la espera del mismo trámite cuentan una sola vez',()=>{
 const i={id:'A',status:'pendiente',type:'aprobar_precio',project_id:p.id,assigned_to:user.email,data:{}};
 const m=model([p],[i,{...i,id:'B',status:'revisado'}]);
 assert.deepEqual(m.rows.filter(s=>s.source.type==='inbox').map(r=>r.key),['inbox:A']);
 assert.ok(matches(projectRow(p),'almacen antiguo ab-42'));
});
test('Entregas con evidencia discordante, sin vehículos archivados',()=>{
 const m=model([{...p,status:'entrega'}],[],[{projectId:'p',statusEntrega:'Entregada'},{projectId:'p',archived:true},{projectId:'p',actaEntrega:{fechaEntrega:'2027-02-26'}}]);
 assert.equal(m.deliveries[0].pending,1);
 assert.equal(m.deliveries[0].mismatch,2);
});
test('Compromiso con IVA y saldos sin IVA, sin inflar montos por registros de prueba y distinguiendo cero',()=>{
 const active={...p,finance2027:{contractValue:{subtotal:700},cashEvents:[{type:'cobro',realDate:'2027-02-14',realSubtotal:700}]},ordenesCompra:[{id:'oc',ocStateV2:'confirmada',partidas:[{cantidad:1,precioUnit:116,ivaBasis:'incluye_iva'}]}]};
 const rows=financeSummary([active,{...active,es_prueba:true},{id:'unknown'}],new Map(),user);
 assert.deepEqual(rows.map(r=>r.total),[116,0,100,null]);
 assert.equal(rows[0].items.length,2);
 assert.equal(rows[0].count,1);
 for(const u of [{role:'empleado'},{role:'admin',permissions:{economics_read:false,economics_write:false}}])assert.deepEqual(financeSummary([active],new Map(),u),[]);
});
test('La respuesta a una edición operativa conserva la revisión sin revelar datos reservados',()=>{
 const u={role:'empleado'};
 const original={...p,__serverUpdatedAt:'revision-3',cotizacion:{utilidadDeseada:74566,retornos:[{amount:51}]},finance2027:{contractValue:{subtotal:12}}};
 const saved=writeResponse('project',original,u);
 assert.equal(saved.__serverUpdatedAt,'revision-3');
 assert.equal(saved.finance2027,undefined);
 assert.equal(saved.cotizacion.retornos,undefined);
 assert.equal(saved.cotizacion.utilidadDeseada,undefined);
 assert.equal(original.cotizacion.utilidadDeseada,74566);
 assert.equal(writeResponse('config',{notif:{resendKey:'test'}},user).notif.resendKey,undefined);
});
import {projectSociety,filterVehiclesBySociety} from './navigation2027.js';
test('Con roles explícitos, la gestora clasifica la operación independientemente de la licitante',()=>{
 const x={company:'SATHRI',companyManagerIdV2:'1',empresaLicitante:'BROKING',companyBidderIdV2:'2'};
 assert.equal(projectSociety(x),'SATHRI');
 assert.equal(projectSociety({...x,company:'SATHIA'}),null);
 assert.equal(projectSociety({...x,company:''}),null);
 assert.equal(filterVehiclesBySociety([{sociedadRecepcion:'SATHRI'}],[],'SATHRI').length,1);
});
