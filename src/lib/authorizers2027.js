// LP-2027-DEV-003C — identidad específica de autorizadores DF-001.
import { RUNTIME } from './runtime.js';

export const SINGLE_APPROVAL_POLICY_V2='santiago-only-v2';
export const DEMO_APPROVER_ID_V2='demo-santiago';
export const DEMO_APPROVER_EMAIL_V2='santiago@demo.local';
export function isDemoApproverV2(user){
  return user?.role==='admin'&&user.active!==false&&user.id===DEMO_APPROVER_ID_V2&&String(user.email||'').toLowerCase()===DEMO_APPROVER_EMAIL_V2;
}
// La capacidad productiva solo se obtiene del endpoint de identidad autenticado.
export function isExclusiveApproverV2(user,runtime=RUNTIME){
  return runtime==='production'?user?.role==='admin'&&user.approverExclusive===true:isDemoApproverV2(user);
}
export const AUTHORIZERS_DEPENDENCY_2027='autorizadores no configurados — dependencia productiva';

export const AUTHORIZATION_FACULTIES_2027=Object.freeze({
  participacion:'participacion',
  validacion_financiera:'validacion_financiera',
  aprobacion_oferta:'aprobacion_oferta',
});

export const PREVIEW_AUTHORIZERS_2027=Object.freeze({
  participacion:Object.freeze(['santiago@demo.local']),
  validacion_financiera:Object.freeze(['mau@demo.local']),
  aprobacion_oferta:Object.freeze(['santiago@demo.local','thiago@demo.local']),
});

const TYPE_TO_FACULTY=Object.freeze({
  autorizar_participacion:'participacion',
  validar_oferta_financiera:'validacion_financiera',
  aprobar_oferta:'aprobacion_oferta',
});

const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';

export function authorizationFacultyForType2027(type){
  return TYPE_TO_FACULTY[type]||null;
}

export function authorizersConfigured2027(runtime=RUNTIME){
  return runtime!=='production';
}

export function authorizerEmails2027(faculty,runtime=RUNTIME){
  if(!authorizersConfigured2027(runtime)) return [];
  return faculty&&Object.values(AUTHORIZATION_FACULTIES_2027).includes(faculty)?[DEMO_APPROVER_EMAIL_V2]:[];
}

export function isRegisteredAuthorizer2027(user,faculty,runtime=RUNTIME){
  if(!user||user.role!=='admin'||!faculty) return false;
  return isDemoApproverV2(user)&&authorizerEmails2027(faculty,runtime).length===1;
}

export function canAuthorizationActorDecide2027({actor,item,runtime=RUNTIME,viewAs=null}={}){
  if(!authorizersConfigured2027(runtime)) return {ok:false,error:AUTHORIZERS_DEPENDENCY_2027};
  if(!actor||actor.role!=='admin') return {ok:false,error:'solo admin'};
  const faculty=authorizationFacultyForType2027(item?.type);
  if(!faculty) return {ok:false,error:'tipo sin facultad DF-001'};
  if(viewAs&&norm(viewAs.email||viewAs)!==norm(actor.email)) return {ok:false,error:'Ver como es solo lectura'};
  if(!isRegisteredAuthorizer2027(actor,faculty,runtime)) return {ok:false,error:'Solo Santiago tiene esta facultad'};
  if(item?.type!=='autorizar_participacion'&&item?.data?.approvalPolicy!==SINGLE_APPROVAL_POLICY_V2) return {ok:false,error:'Ciclo histórico pendiente de revisión V-11'};
  if(norm(item?.assigned_to)!==norm(actor.email)) return {ok:false,error:'solicitud asignada a otro autorizador'};
  return {ok:true,faculty};
}
