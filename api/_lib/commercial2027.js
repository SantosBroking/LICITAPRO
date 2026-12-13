'use strict';
// LP-2027-DEV-003D — validadores/manejadores puros reutilizables por endpoints existentes.
// No es una función serverless: api/_lib/** no cuenta para el límite Vercel.
const LP2027_COMMERCIAL_PERSISTENCE=false;
const UNAVAILABLE='no disponible — persistencia comercial productiva inactiva';
const SOCIEDADES=new Set(['BROKING','SATHRI']);
const DF001_FACULTY={
  autorizar_participacion:'participacion',
  validar_oferta_financiera:'validacion_financiera',
  aprobar_oferta:'aprobacion_oferta',
};
const FINAL=new Set(['aprobado','rechazado','cambios_solicitados']);

function requireAdmin(profile){
  if(!profile||profile.active!==true||profile.role!=='admin')return {ok:false,status:403,error:'Solo admin'};
  return {ok:true};
}
function validateSociedad(s){return SOCIEDADES.has(s);}
function validateQuotePayload(payload={}){
  if(!validateSociedad(payload.sociedad))return {ok:false,status:400,error:'sociedad inválida'};
  if(payload.quoteUid!=null&&!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(payload.quoteUid))return {ok:false,status:400,error:'quote_uid inválido'};
  return {ok:true};
}
function validateFreezePayload(payload={}){
  if(!payload.quoteUid||!payload.snapshot||!payload.integrity||!payload.engineRef)return {ok:false,status:400,error:'freeze payload incompleto'};
  if(Object.prototype.hasOwnProperty.call(payload.snapshot,'pdfClienteHtml'))return {ok:false,status:400,error:'HTML no permitido en snapshot'};
  if((payload.pdfHtmlRef&&!payload.pdfHtmlSha256)||(!payload.pdfHtmlRef&&payload.pdfHtmlSha256))return {ok:false,status:400,error:'referencia/hash HTML incompletos'};
  return {ok:true};
}
async function freezeQuoteVersion({profile,payload,db,enabled=LP2027_COMMERCIAL_PERSISTENCE}){
  const admin=requireAdmin(profile);if(!admin.ok)return admin;
  if(!enabled)return {ok:false,status:409,error:UNAVAILABLE};
  const valid=validateFreezePayload(payload);if(!valid.ok)return valid;
  const {data,error}=await db.rpc('lp_freeze_quote_version',{
    p_quote_uid:payload.quoteUid,p_snapshot:payload.snapshot,p_integrity:payload.integrity,p_engine_ref:payload.engineRef,
    p_frozen_by:profile.id,p_frozen_at:payload.frozenAt,p_based_on:payload.basedOn??null,
    p_pdf_html_ref:payload.pdfHtmlRef??null,p_pdf_html_sha256:payload.pdfHtmlSha256??null,
  });
  return error?{ok:false,status:502,error:error.message}:{ok:true,data};
}
async function validateDf001Decision({profile,item,db}){
  const admin=requireAdmin(profile);if(!admin.ok)return admin;
  const faculty=DF001_FACULTY[item?.type];
  if(!faculty)return {ok:true,df001:false};
  if(profile.email!==item.assigned_to)return {ok:false,status:403,error:'Solicitud asignada a otro autorizador'};
  if(FINAL.has(item.status))return {ok:false,status:409,error:'La decisión ya es final'};
  const {data:authRows,error:authErr}=await db.from('lp_authorizers').select('email,facultad,active')
    .eq('email',profile.email).eq('facultad',faculty).eq('active',true).limit(1);
  if(authErr||!authRows?.length)return {ok:false,status:403,error:'usuario sin facultad registrada'};
  if(item.type!=='autorizar_participacion'){
    const uid=item.data?.quoteUid,number=Number(item.data?.versionNumber),integrity=item.data?.versionIntegrity;
    if(!uid||!number||!integrity)return {ok:false,status:409,error:'Referencia de versión incompleta'};
    const {data:versions,error:vErr}=await db.from('quote_version').select('integrity')
      .eq('origin','lp2027').eq('quote_uid',uid).eq('version_number',number).limit(1);
    if(vErr||!versions?.length||versions[0].integrity!==integrity)return {ok:false,status:409,error:'La integridad de la versión no coincide'};
  }
  return {ok:true,df001:true,faculty};
}
async function readCommercial({profile,db,sociedad}){
  const admin=requireAdmin(profile);if(!admin.ok)return admin;
  if(sociedad&&!validateSociedad(sociedad))return {ok:false,status:400,error:'sociedad inválida'};
  let q=db.from('quote').select('id,quote_uid,sociedad,lp_kind,client_name,draft,linked_project_id,history').eq('origin','lp2027');
  if(sociedad)q=q.eq('sociedad',sociedad);
  const {data,error}=await q;
  return error?{ok:false,status:502,error:error.message}:{ok:true,data:data||[]};
}
module.exports={
  LP2027_COMMERCIAL_PERSISTENCE,UNAVAILABLE,DF001_FACULTY,FINAL,
  requireAdmin,validateSociedad,validateQuotePayload,validateFreezePayload,
  freezeQuoteVersion,validateDf001Decision,readCommercial,
};
