import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectDateSignals,selectDocumentHealthSignals,selectCompanyDocSignals,selectUserDecisions,selectWaitingAuthorizations,
  selectStalledSignals,filterSignalsBySociety,selectTeamLoad,buildAttention2027,sortSignals,orderSignalsForLens,
  buildWorkQueue2027,filterWorkItemsBySociety,getUserAttentionCount,WORK_BUCKETS
} from './attention2027.js';
import { ATTENTION_THRESHOLDS } from './attention_thresholds.js';
import { sanitizeProjectsForRole } from './data_sanitize.js';
import { canView, sanitizeProjectTab } from './permissions.js';

const NOW='2027-06-15T12:00:00.000Z',DAY=86400000;
const day=n=>new Date(new Date(NOW).getTime()+n*DAY).toISOString().slice(0,10);
const stamp=n=>new Date(new Date(NOW).getTime()+n*DAY).toISOString();
const admin={name:'Santiago',email:'santiago@demo.local',role:'admin'};
const emp={name:'Eduardo',email:'eduardo@demo.local',role:'empleado'};
const baseProject=(extra={})=>({id:'p',name:'P',company:'BROKING',empresaLicitante:'BROKING',status:'preparacion',responsable:'Eduardo',activity:[],firmas:[],ordenesCompra:[],docs:[],cotizacion:{},...extra});
const inbox=(extra={})=>({id:'i',type:'otro',status:'pendiente',created_by:'x@demo.local',assigned_to:emp.email,created_at:stamp(-2),updated_at:stamp(-1),data:{prioridad:'media',accionSolicitada:'',...extra.data},...extra});

test('A1 positivo/negativo',()=>{assert.equal(selectDateSignals([baseProject({fechaPropuesta:day(2)})],NOW).length,1);assert.equal(selectDateSignals([baseProject({fechaPropuesta:day(10)})],NOW).length,0);});
test('A2 positivo/negativo',()=>{assert.ok(selectDocumentHealthSignals([{id:'p',status:'contrato',docs:[],cotizacion:{},ordenesCompra:[]}]).length>0);assert.equal(selectDocumentHealthSignals([{id:'p',status:'prospecto',docs:[{category:'Bases'}],cotizacion:{},ordenesCompra:[]}]).length,0);});
test('A3 positivo/negativo',()=>{assert.equal(selectCompanyDocSignals([{id:'c',name:'BROKING',baseDocs:[{id:'d',expirationDate:day(10)}]}],NOW).length,1);assert.equal(selectCompanyDocSignals([{id:'c',name:'BROKING',baseDocs:[{id:'d',expirationDate:day(40)}]}],NOW).length,0);});
test('D1 positivo/negativo',()=>{const i=inbox({type:'aprobar_precio',assigned_to:admin.email,data:{accionSolicitada:'aprobar'}});assert.equal(selectUserDecisions([i],admin).length,1);assert.equal(selectUserDecisions([{...i,status:'cerrado'}],admin).length,0);});
test('D2 positivo/negativo y admin-only',()=>{const p={id:'p',firmas:[{id:'f',estatus:'en_firma',responsable:{nombre:'Thiago'}}],ordenesCompra:[]};assert.equal(selectWaitingAuthorizations([p],[],admin).length,1);assert.equal(selectWaitingAuthorizations([{...p,firmas:[{...p.firmas[0],estatus:'completado'}]}],[],admin).length,0);assert.equal(selectWaitingAuthorizations([p],[],emp).length,0);});

test('C1: tiempo solo nunca clasifica detenido y umbrales están deshabilitados',()=>{
  assert.equal(ATTENTION_THRESHOLDS.enabled,false);
  assert.equal(ATTENTION_THRESHOLDS.label,'PENDIENTE DE DECISIÓN — Santiago');
  const oldInbox=inbox({id:'old',status:'pendiente',updated_at:stamp(-100)});
  const oldFirma={id:'f',estatus:'en_firma',fechaCreacion:day(-100),responsable:{email:emp.email}};
  const oldOC={id:'oc',fecha:day(-100),requiereFirma:true,estadoOperativo:'en_firma'};
  const p=baseProject({activity:[{date:stamp(-100)}],firmas:[oldFirma],ordenesCompra:[oldOC]});
  const stalled=selectStalledSignals([p],[oldInbox],NOW);
  assert.equal(stalled.length,0);
  assert.ok(selectStalledSignals([], [{...oldInbox,status:'cambios_solicitados'}], NOW).some(s=>s.id==='S1:old'));
  assert.ok(selectStalledSignals([], [{...oldInbox,id:'rejected',status:'rechazado'}], NOW).some(s=>s.id==='S1:rejected'));
  assert.ok(selectStalledSignals([baseProject({firmas:[{...oldFirma,estatus:'rechazado'}]})],[],NOW).some(s=>s.id==='S2:p:f'));
  assert.ok(selectStalledSignals([baseProject({fechaPropuesta:day(-1)})],[],NOW).some(s=>s.id==='S3:p:fechaPropuesta'));
  assert.ok(!selectStalledSignals([baseProject({status:'presentada',fechaPropuesta:day(-1)})],[],NOW).some(s=>s.id.startsWith('S3:')));
});

test('CRITICO documental aparece entre detenidas sin crear señal duplicada',()=>{
  const p={id:'p',name:'P',status:'contrato',docs:[],cotizacion:{},ordenesCompra:[],firmas:[],activity:[]};
  const a=buildAttention2027({projects:[p],user:admin,now:NOW});
  const criticalDocs=a.docs.filter(s=>s.source?.severity==='CRITICO');
  assert.ok(criticalDocs.length>0);
  assert.ok(criticalDocs.every(s=>a.stalled.some(x=>x.id===s.id)));
  assert.equal(new Set(a.signals.map(s=>s.id)).size,a.signals.length);
});

test('C2: ninguna lente oculta decisiones, autorizaciones ni asuntos asignados',()=>{
  const signals=[
    {id:'d',kind:'decision',person:admin.email,severity:'high'},
    {id:'a',kind:'authorization',severity:'high'},
    {id:'mine',kind:'doc_health',person:admin.email,severity:'medium'},
    {id:'other',kind:'date_alert',person:'otro@demo.local',severity:'low'},
  ];
  for(const lens of ['Dirección','Finanzas','Comercial','Operación']){
    const out=orderSignalsForLens(signals,lens,admin,NOW);
    assert.deepEqual(new Set(out.map(s=>s.id)),new Set(signals.map(s=>s.id)));
    for(const id of ['d','a','mine']) assert.ok(out.some(s=>s.id===id),lens+' ocultó '+id);
  }
});

test('bandejas: reglas positivas, negativas y una sola bandeja por asunto',()=>{
  const other={name:'Victoria',email:'victoria@demo.local',role:'empleado'};
  const items=[
    inbox({id:'auth',type:'aprobar_precio',data:{accionSolicitada:'aprobar',dueDate:day(2)}}),
    inbox({id:'review',type:'revisar_documento',data:{accionSolicitada:'revisar'}}),
    inbox({id:'do',type:'otro',data:{accionSolicitada:'corregir'}}),
    inbox({id:'wait',type:'otro',status:'en_revision',created_by:emp.email,assigned_to:other.email}),
    inbox({id:'delegated',type:'otro',status:'pendiente',created_by:emp.email,assigned_to:other.email}),
    inbox({id:'closed',type:'aprobar_precio',status:'cerrado',data:{accionSolicitada:'aprobar'}}),
  ];
  const q=buildWorkQueue2027({projects:[],inboxItems:items,user:emp,now:NOW});
  assert.equal(q.items.find(x=>x.key==='inbox:auth').bucket,'Autorizar');
  assert.equal(q.items.find(x=>x.key==='inbox:review').bucket,'Revisar');
  assert.equal(q.items.find(x=>x.key==='inbox:do').bucket,'Hacer');
  assert.equal(q.items.find(x=>x.key==='inbox:wait').bucket,'Esperando respuesta');
  assert.equal(q.items.find(x=>x.key==='inbox:delegated').bucket,'Delegado');
  assert.ok(!q.items.some(x=>x.key==='inbox:closed'));
  assert.equal(new Set(q.items.map(x=>x.key)).size,q.items.length);
  assert.equal(q.upcoming.filter(x=>x.key==='inbox:auth').length,1);
  assert.equal(q.count,q.items.length);
  assert.deepEqual(Object.keys(q.buckets),WORK_BUCKETS);
});

test('bandejas legacy firmas respetan paso actual',()=>{
  const p=baseProject({firmas:[
    {id:'a',estatus:'en_firma',fechaCreacion:day(-1),creadoPor:{email:'x@demo.local'},responsable:{email:emp.email}},
    {id:'b',estatus:'rechazado',fechaCreacion:day(-1),creadoPor:{email:emp.email},responsable:{email:'x@demo.local'}},
    {id:'c',estatus:'en_visto',fechaCreacion:day(-1),creadoPor:{email:emp.email},responsable:{email:'x@demo.local'}},
  ]});
  const e=buildWorkQueue2027({projects:[p],user:emp,now:NOW});
  assert.equal(e.items.find(x=>x.key==='firma:p:a').bucket,'Autorizar');
  assert.equal(e.items.find(x=>x.key==='firma:p:b').bucket,'Hacer');
  assert.equal(e.items.find(x=>x.key==='firma:p:c').bucket,'Esperando respuesta');
  const a=buildWorkQueue2027({projects:[p],user:admin,now:NOW});
  assert.equal(a.items.find(x=>x.key==='firma:p:c').bucket,'Autorizar');
});

test('consistencia: conteo Inicio = Mi trabajo para usuario/sociedad/fecha',()=>{
  const p=baseProject({fechaPropuesta:day(2)});
  const i=inbox({id:'a',type:'revisar_documento',data:{accionSolicitada:'revisar'}});
  const a=buildAttention2027({projects:[p],inboxItems:[i],user:emp,now:NOW});
  assert.equal(getUserAttentionCount(a,emp,'BROKING'),filterWorkItemsBySociety(a.work.items,'BROKING').length);
  assert.equal(getUserAttentionCount(a,emp,'Global'),a.work.count);
});

test('selectores no mutan entradas congeladas',()=>{const p=Object.freeze({id:'p',status:'preparacion',fechaPropuesta:day(2),activity:Object.freeze([]),firmas:Object.freeze([]),ordenesCompra:Object.freeze([]),docs:Object.freeze([]),cotizacion:Object.freeze({})});assert.doesNotThrow(()=>buildAttention2027({projects:Object.freeze([p]),companies:Object.freeze([]),inboxItems:Object.freeze([]),profiles:Object.freeze([]),user:emp,now:NOW}));});
test('seguridad: empleado no transporta estratégicos ni carga del equipo',()=>{const raw=[{id:'p',name:'P',status:'preparacion',responsable:'Eduardo',montoEstimado:100,utilidadDeseada:987654321,retornos:{secreto:'RETORNO-OCULTO'},cotizacion:{utilidadDeseada:123456789,partidas:[]},docs:[],firmas:[],activity:[],ordenesCompra:[]}];const safe=sanitizeProjectsForRole(raw,emp);const out=buildAttention2027({projects:safe,user:emp,now:NOW});const t=JSON.stringify(out);for(const x of ['987654321','123456789','RETORNO-OCULTO','utilidadDeseada','retornos'])assert.ok(!t.includes(x));assert.equal(out.team.length,0);});
test('sociedad y No identificado',()=>{const sigs=[{id:'b',society:'BROKING'},{id:'s',society:'SATHRI'},{id:'u',society:null}];assert.deepEqual(filterSignalsBySociety(sigs,'BROKING').map(x=>x.id),['b']);assert.deepEqual(filterSignalsBySociety(sigs,'Sin clasificar').map(x=>x.id),['u']);const rows=selectTeamLoad([{id:'p',responsable:'Persona X',firmas:[]}],[],[{name:'Santiago',email:'s@demo.local'}]);assert.equal(rows.find(r=>r.person==='No identificado').projects,1);});
test('prioridad: severidad, vencido, fecha, prioridad inbox',()=>{const s=sortSignals([{id:'low',severity:'medium'},{id:'urgent',severity:'critical',dueDate:day(2),inboxPriority:'urgente'},{id:'expired',severity:'critical',dueDate:day(-1),inboxPriority:'baja'}],NOW);assert.deepEqual(s.map(x=>x.id),['expired','urgent','low']);});

test('enlaces de cada asunto resuelven a vista/pestaña permitida para empleado',()=>{
  const p=baseProject({fechaPropuesta:day(2)});
  const q=buildWorkQueue2027({projects:[p],inboxItems:[inbox({id:'r',type:'revisar_documento',data:{accionSolicitada:'revisar'}})],user:emp,now:NOW});
  assert.ok(q.items.length>0);
  q.items.forEach(i=>{
    assert.ok(i.action?.view);
    if(i.action.view==='project_detail') assert.equal(sanitizeProjectTab(i.action.projTab,emp),i.action.projTab);
    else assert.equal(canView(i.action.view,emp),true);
  });
});

test('bandejas cubren firma Inbox, proyecto asignado, OC con firmante y delegado admin con pendiente real',()=>{
  const firmaInbox=inbox({id:'fi',type:'firma_documento',assigned_to:emp.email,data:{accionSolicitada:'firmar',firmaStatus:'pendiente_firma'}});
  const assignedProject=baseProject({id:'pa',fechaPropuesta:day(2),responsable:emp.name});
  const ocProject=baseProject({id:'po',responsable:'Victoria',ordenesCompra:[{id:'oc',folio:'OC',fecha:day(-1),estadoOperativo:'en_firma',requiereFirma:true,firmanteEmail:emp.email}]});
  const e=buildWorkQueue2027({projects:[assignedProject,ocProject],inboxItems:[firmaInbox],user:emp,now:NOW});
  assert.equal(e.items.find(x=>x.key==='inbox:fi').bucket,'Autorizar');
  assert.ok(e.items.some(x=>x.key.startsWith('signal:A1:pa:')&&x.bucket==='Hacer'));
  assert.equal(e.items.find(x=>x.key==='oc:po:oc').bucket,'Autorizar');

  const delegatedProject=baseProject({id:'pd',responsable:'Victoria'});
  const pending=inbox({id:'pd-i',project_id:'pd',created_by:'victoria@demo.local',assigned_to:'eduardo@demo.local'});
  const a=buildWorkQueue2027({projects:[delegatedProject],inboxItems:[pending],user:admin,now:NOW});
  assert.equal(a.items.find(x=>x.key==='project-delegated:pd').bucket,'Delegado');
});


test('B3: ciclo histórico se revisa por Santiago, ciclo nuevo solo se autoriza por Santiago',()=>{
  const p={id:'p',name:'P',company:'BROKING',responsable:'Santiago',status:'preparacion'};
  const mk=(id,type,assigned,version,cycle,status='pendiente',started='2027-01-01')=>({
    id,type,status,project_id:'p',assigned_to:assigned,created_by:'santiago@demo.local',created_at:started,updated_at:started,
    data:{accionSolicitada:'aprobar',quoteUid:'q',versionNumber:version,versionIntegrity:'h'+version,authorizationCycleId:cycle,authorizationCycleStartedAt:started}
  });
  const old=mk('old','validar_oferta_financiera','mau@demo.local',1,'c1','pendiente','2027-01-01');
  const current=mk('new','validar_oferta_financiera','mau@demo.local',2,'c2','pendiente','2027-01-02');
  const items=[old,current];
  const mau={name:'Mau',email:'mau@demo.local',role:'admin'};
  const santiago={id:'demo-santiago',name:'Santiago',email:'santiago@demo.local',role:'admin'};
  const q=buildWorkQueue2027({projects:[p],inboxItems:items,user:mau});
  assert.equal(q.buckets.Autorizar.filter(x=>x.source?.type==='inbox').length,0);
  assert.equal(selectUserDecisions(items,mau,[p]).length,0);
  assert.equal(selectUserDecisions(items,santiago,[p]).length,1);
  assert.equal(buildWorkQueue2027({projects:[p],inboxItems:items,user:santiago}).buckets.Revisar.find(x=>x.source?.type==='inbox')?.source.ref,'new');
  const newCycle=mk('v3','aprobar_oferta',santiago.email,3,'c3','pendiente','2027-01-03');
  newCycle.data.approvalPolicy='santiago-only-v2';
  assert.equal(buildWorkQueue2027({projects:[p],inboxItems:[...items,newCycle],user:santiago}).buckets.Autorizar.find(x=>x.source?.type==='inbox')?.source.ref,'v3');
  assert.equal(selectWaitingAuthorizations([p],items,santiago).filter(x=>x.source?.type==='inbox').length,1);
});
