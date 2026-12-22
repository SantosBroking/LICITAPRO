import test from 'node:test';
import assert from 'node:assert/strict';
import { canAuthorizationActorDecide2027,AUTHORIZERS_DEPENDENCY_2027 } from './authorizers2027.js';
import { participationAuthorizationState2027,offerAuthorizationState2027,authorizationBlockingReason2027,isCurrentAuthorizationItem2027,authorizationRuleForProject2027 } from './authorization_workflow2027.js';

const s={id:'demo-santiago',role:'admin',name:'Santiago',email:'santiago@demo.local'};
const t={role:'admin',name:'Thiago',email:'thiago@demo.local'};
const m={role:'admin',name:'Mau',email:'mau@demo.local'};
const outsider={role:'admin',name:'Otro Admin',email:'otro-admin@demo.local'};
const base=(id,type,assigned,status='pendiente',extra={})=>({
  id,type,status,project_id:'p',assigned_to:assigned,created_at:extra.created_at||'2027-01-01T12:00:00Z',history:extra.history||[],
  data:{quoteUid:'q',versionNumber:1,versionIntegrity:'hash1',authorizationCycleId:'c1',authorizationCycleStartedAt:'2027-01-01T12:00:00Z',...(extra.data||{})}
});

test('registro usa identidad exacta: admin genérico y Ver como no conceden facultades',()=>{
  const item=base('x','aprobar_oferta',s.email,'pendiente',{data:{approvalPolicy:'santiago-only-v2'}});
  assert.equal(canAuthorizationActorDecide2027({actor:s,item,runtime:'demo'}).ok,true);
  assert.equal(canAuthorizationActorDecide2027({actor:outsider,item,runtime:'demo'}).ok,false);
  assert.equal(canAuthorizationActorDecide2027({actor:s,item,runtime:'demo',viewAs:t}).ok,false);
  assert.equal(canAuthorizationActorDecide2027({actor:t,item,runtime:'demo'}).ok,false);
  assert.equal(canAuthorizationActorDecide2027({actor:s,item,runtime:'production'}).error,AUTHORIZERS_DEPENDENCY_2027);
});

test('DF-001 aplica solo a Licitación pública',()=>{
  assert.equal(authorizationRuleForProject2027({tipoOperacion:'Licitación pública'}).applies,true);
  assert.equal(authorizationRuleForProject2027({tipoOperacion:'Venta privada'}).applies,false);
});

test('participación deriva estados sin escribir proyecto',()=>{
  assert.equal(participationAuthorizationState2027('p',[]).state,'no_solicitada');
  const pending={id:'p1',type:'autorizar_participacion',status:'pendiente',project_id:'p',created_at:'2027-01-01'};
  assert.equal(participationAuthorizationState2027('p',[pending]).state,'pendiente');
  assert.equal(participationAuthorizationState2027('p',[{...pending,status:'aprobado'}]).state,'autorizada');
  assert.equal(participationAuthorizationState2027('p',[{...pending,status:'cambios_solicitados'}]).state,'devuelta');
});

test('oferta solo se autoriza con Mau + Santiago + Thiago de misma versión e integridad',()=>{
  const mau=base('m','validar_oferta_financiera',m.email,'aprobado');
  const san=base('s','aprobar_oferta',s.email,'aprobado');
  const thi=base('t','aprobar_oferta',t.email,'pendiente');
  let st=offerAuthorizationState2027('q',1,[mau,san,thi]);
  assert.equal(st.state,'en_aprobacion'); assert.deepEqual(st.missing,['Thiago']);
  st=offerAuthorizationState2027('q',1,[mau,san,{...thi,status:'aprobado'}]);
  assert.equal(st.state,'autorizada_para_presentacion');

  const wrongIntegrity={...thi,status:'aprobado',data:{...thi.data,versionIntegrity:'otro'}};
  assert.equal(offerAuthorizationState2027('q',1,[mau,san,wrongIntegrity]).state,'en_aprobacion');

  const wrongVersion={...thi,status:'aprobado',data:{...thi.data,versionNumber:2,authorizationCycleId:'c2',authorizationCycleStartedAt:'2027-01-02'}};
  assert.notEqual(offerAuthorizationState2027('q',1,[mau,san,wrongVersion]).state,'autorizada_para_presentacion');
});

test('devolución/rechazo hacen terminal la versión y ciclo posterior sustituye al anterior',()=>{
  const mau=base('m','validar_oferta_financiera',m.email,'cambios_solicitados',{history:[{accion:'cambios_solicitados',comentario:'corregir'}]});
  assert.equal(offerAuthorizationState2027('q',1,[mau]).state,'devuelta');
  assert.equal(isCurrentAuthorizationItem2027(mau,[mau]),false);

  const old=base('o','validar_oferta_financiera',m.email,'pendiente');
  const newer=base('n','validar_oferta_financiera',m.email,'pendiente',{created_at:'2027-01-03',data:{versionNumber:2,versionIntegrity:'hash2',authorizationCycleId:'c2',authorizationCycleStartedAt:'2027-01-03'}});
  const st=offerAuthorizationState2027('q',1,[old,newer]);
  assert.equal(st.state,'sustituida'); assert.equal(st.substitutedBy,2);
  assert.match(authorizationBlockingReason2027({projectId:'p',quoteUid:'q',versionNumber:1,inboxItems:[{id:'pa',type:'autorizar_participacion',status:'aprobado',project_id:'p',created_at:'2027-01-01'},old,newer]}),/sustituida/i);
});


test('un ciclo terminal conserva devuelta/rechazada aunque exista una versión posterior',()=>{
  const returned=base('ret','validar_oferta_financiera',m.email,'cambios_solicitados',{history:[{accion:'cambios_solicitados',comentario:'corregir'}]});
  const newer=base('new','validar_oferta_financiera',m.email,'pendiente',{created_at:'2027-01-03',data:{versionNumber:2,versionIntegrity:'hash2',authorizationCycleId:'c2',authorizationCycleStartedAt:'2027-01-03'}});
  assert.equal(offerAuthorizationState2027('q',1,[returned,newer]).state,'devuelta');
});
