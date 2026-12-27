import {writeResponse} from '../lib/write_response.js';
import {updateReminderV2} from '../lib/directory_reminders_v2.js';
import {copyCompanyRolesV2,companyRolesChangedV2,validateCompanyRolesV2,sanitizeCompanyV2} from '../lib/company_directory_v2.js';
import {validateProjectStatusSaveV2,copyStatusEvidenceV2} from '../lib/project_status_v2.js';
import {validateOCSaveV2} from '../lib/oc_v2.js';
import {projectEconomicsResponseV2} from '../lib/economics_access_v2.js';
// LP-2027-DEV-001 — handlers locales del preview demo. Ninguna red.
import {
  sanitizeProjectsForRole, sanitizeVehiclesForRole, sanitizeCompaniesForRole,
  sanitizeConfigForRole, removeSensitiveKeysDeep, sanitizeProjectUpdateForRole,
  sanitizeVehicleUpdateForRole, sanitizeCompanyUpdateForRole, sanitizeConfigUpdateForRole,
} from '../lib/data_sanitize.js';
import { getDemoState, setDemoState, getActiveDemoProfile, readDemoAudit } from './client.js';
import { canAuthorizationActorDecide2027, PREVIEW_AUTHORIZERS_2027, SINGLE_APPROVAL_POLICY_V2, DEMO_APPROVER_EMAIL_V2, isDemoApproverV2 } from '../lib/authorizers2027.js';
import {
  isAuthorizationInbox2027, authorizationRuleForProject2027, participationAuthorizationState2027,
  offerAuthorizationState2027, isCurrentAuthorizationItem2027, presentationRecorded2027
} from '../lib/authorization_workflow2027.js';
import { verifyFrozenVersion2027 } from '../lib/quote_version_model2027.js';
import { validateUserMutationV2 } from '../lib/user_policy_v2.js';
import { validateEconomicsOverride2027 } from '../lib/economics_permissions2027.js';

function json(body,status=200){
  return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
}
function bodyOf(init={}){
  if (!init.body) return {};
  if (typeof init.body==='string') { try{return JSON.parse(init.body);}catch(e){return{};} }
  return init.body;
}
function dataRows(state,table){ return (state.tables[table]||[]).map(r=>r.data).filter(Boolean); }
function upsertDataRow(state,table,value,extra={}){
  const rows=state.tables[table]||(state.tables[table]=[]);
  const idx=rows.findIndex(r=>r.id===value.id);
  const row={...(idx>=0?rows[idx]:{}),id:value.id,user_id:'demo-workspace-lp2027',data:value,updated_at:new Date().toISOString(),...extra};
  if(idx>=0) rows[idx]=row; else rows.push(row);
  return value;
}
function profileUser(){
 const seed=getActiveDemoProfile(),state=getDemoState();
 const p=(state.tables?.user_profiles||[]).find(x=>x.id===seed.id)||seed;
 const permissions={...(p.permissions||{})};
 if(p.economics_read!==null&&p.economics_read!==undefined)permissions.economics_read=p.economics_read===true;
 if(p.economics_write!==null&&p.economics_write!==undefined)permissions.economics_write=p.economics_write===true;
 return {id:p.id,name:p.name,email:p.email,role:p.active===false?null:p.role,active:p.active,permissions,workspaceId:'demo-workspace-lp2027'};
}
function mexicoTimestamp2027(date=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'longOffset'
  }).formatToParts(date).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
  const offset=(parts.timeZoneName||'GMT-06:00').replace('GMT','');
  return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute+':'+parts.second+offset;
}
function projectRow(state,id){ return (state.tables.projects||[]).find(r=>r.id===id); }
function versionRow(state,quoteUid,number){ return (state.tables.quote_versions||[]).find(v=>v.quoteUid===quoteUid&&Number(v.number)===Number(number)); }
function authCycleId(quoteUid,versionNumber){ return 'auth-'+String(quoteUid).slice(0,8)+'-v'+versionNumber+'-'+Date.now().toString(36); }
function authInboxItem({type,project,assignedTo,createdBy,data,title,at}){
  return {
    id:'demo-auth-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),
    workspace_id:'demo-workspace-lp2027',project_id:project.id,type,status:'pendiente',
    title,message:'Flujo DF-001 — Preview ficticio',created_by:createdBy,assigned_to:assignedTo,
    created_at:at,updated_at:at,seen_by_admin_at:null,seen_by_creator_at:null,
    history:[{accion:'creado',por:createdBy,nombre:'Sistema DF-001',fecha:at,comentario:'',versionIntegrity:data?.versionIntegrity??null}],
    data:{prioridad:'alta',accionSolicitada:'aprobar',source:'df001',...data}
  };
}
function frozenDecisionData(project,version,cycleId,startedAt){
  const c=version.snapshot?.calc||{},missing=version.snapshot?.warnings?.missingCosts||[];
  return {
    proyectoNombre:project.name||project.id,sociedad:project.company||project.empresaLicitante||'',
    folio:version.snapshot?.cot?.folio||'',quoteUid:version.quoteUid,versionNumber:version.number,
    versionIntegrity:version.integrity,frozenAt:version.frozenAt,
    authorizationCycleId:cycleId,authorizationCycleStartedAt:startedAt,
    ventaTotal:c.ventaTotal,ventaSIVA:c.ventaSIVA,ivaVenta:c.ivaVenta,costoTotalCIVA:c.costoTotalCIVA,
    utilBruta:c.utilBruta,utilNeta:c.utilNeta,margen:c.margen,margenNeto:c.margenNeto,unidades:c.unidades,
    missingCostsCount:missing.length,missingCostsLabels:missing.map(x=>x.name||x.key||'Costo pendiente').slice(0,20)
  };
}
function handleAuthorization(payload){
  const state=getDemoState(),actor=profileUser(),rows=state.tables.inbox_items||[];
  const action=payload?.action;
  if(actor.role!=='admin') return {error:'Solo admin puede usar DF-001',status:403};
  if(action==='request_participation'){
    const row=projectRow(state,payload.projectId),project=row?.data;
    if(!project) return {error:'Proyecto no encontrado',status:404};
    const rule=authorizationRuleForProject2027(project);
    if(!rule.applies) return {error:rule.message,status:400};
    const current=participationAuthorizationState2027(project.id,rows);
    if(current.state==='pendiente'||current.state==='autorizada') return {error:'La participación ya está '+current.state,status:409};
    const at=mexicoTimestamp2027();
    const item=authInboxItem({
      type:'autorizar_participacion',project,assignedTo:PREVIEW_AUTHORIZERS_2027.participacion[0],createdBy:actor.email,at,
      title:'Autorizar participación — '+(project.name||project.id),
      data:{proyectoNombre:project.name||project.id,sociedad:project.company||'',folio:project.numLicitacion||'',authorizationCycleStartedAt:at}
    });
    rows.push(item); setDemoState(state); return {item};
  }
  if(action==='request_offer'){
    const row=projectRow(state,payload.projectId),project=row?.data;
    if(!project) return {error:'Proyecto no encontrado',status:404};
    const rule=authorizationRuleForProject2027(project);
    if(!rule.applies) return {error:rule.message,status:400};
    if(participationAuthorizationState2027(project.id,rows).state!=='autorizada') return {error:'Participación no autorizada',status:409};
    const version=versionRow(state,payload.quoteUid,payload.versionNumber);
    if(!version) return {error:'Versión congelada no encontrada',status:404};
    if(version.integrity!==payload.versionIntegrity||!verifyFrozenVersion2027(version).ok) return {error:'La versión congelada difiere del motor actual o fue alterada',status:409};
    const existing=offerAuthorizationState2027(version.quoteUid,version.number,rows);
    if(existing.state!=='no_solicitada') return {error:'Esta versión ya tuvo un ciclo; corregir exige congelar una nueva versión',status:409};
    const at=mexicoTimestamp2027(),cycleId=authCycleId(version.quoteUid,version.number),data=frozenDecisionData(project,version,cycleId,at);
    const item=authInboxItem({
      type:'aprobar_oferta',project,assignedTo:DEMO_APPROVER_EMAIL_V2,
      createdBy:actor.email,data:{...data,approvalPolicy:SINGLE_APPROVAL_POLICY_V2},title:'Aprobar oferta '+version.label+' — '+(project.name||project.id),at
    });
    rows.push(item); setDemoState(state); return {item};
  }
  if(action==='decide'){
    const item=rows.find(x=>x.id===payload.itemId);
    if(!item||!isAuthorizationInbox2027(item)) return {error:'Solicitud DF-001 no encontrada',status:404};
    if(['aprobado','rechazado','cambios_solicitados'].includes(item.status)) return {error:'La decisión ya es final',status:409};
    const permission=canAuthorizationActorDecide2027({actor,item,runtime:'demo'});
    if(!permission.ok) return {error:permission.error,status:403};
    if(!isCurrentAuthorizationItem2027(item,rows)) return {error:'El ciclo ya no está vigente',status:409};
    const decision=payload.decision;
    if(!['aprobado','rechazado','cambios_solicitados'].includes(decision)) return {error:'Decisión no válida',status:400};
    const observation=String(payload.observation||'').trim();
    if((decision==='rechazado'||decision==='cambios_solicitados')&&!observation) return {error:'La observación es obligatoria',status:400};
    let version=null;
    if(item.type!=='autorizar_participacion'){
      version=versionRow(state,item.data?.quoteUid,item.data?.versionNumber);
      if(!version||version.integrity!==item.data?.versionIntegrity||!verifyFrozenVersion2027(version).ok) return {error:'La versión congelada difiere del motor actual o fue alterada',status:409};
    }
    const at=mexicoTimestamp2027();
    item.status=decision; item.updated_at=at;
    item.history=[...(item.history||[]),{accion:decision,por:actor.email,nombre:actor.name,fecha:at,comentario:observation,versionIntegrity:item.data?.versionIntegrity??null}];
    item.seen_by_admin_at=at;
    setDemoState(state,{source:'DF-001',reason:observation||'Decisión de autorización'}); return {item};
  }
  if(action==='register_presentation'){
    const row=projectRow(state,payload.projectId),project=row?.data;
    if(!project) return {error:'Proyecto no encontrado',status:404};
    const version=versionRow(state,payload.quoteUid,payload.versionNumber);
    if(!version||version.integrity!==payload.versionIntegrity||!verifyFrozenVersion2027(version).ok) return {error:'La versión congelada difiere del motor actual o fue alterada',status:409};
    const st=offerAuthorizationState2027(payload.quoteUid,payload.versionNumber,rows);
    if(st.state!=='autorizada_para_presentacion') return {error:'La oferta no está autorizada para presentación',status:409};
    if(presentationRecorded2027(project,payload.quoteUid,payload.versionNumber,payload.versionIntegrity)) return {error:'La presentación ya fue registrada para esta versión',status:409};
    const at=mexicoTimestamp2027(),statusBefore=project.status;
    project.activity=[...(project.activity||[]),{
      tipo:'oferta_presentada',quoteUid:payload.quoteUid,versionNumber:Number(payload.versionNumber),
      versionIntegrity:payload.versionIntegrity,fecha:at,por:actor.email,nombre:actor.name,nota:String(payload.note||'').slice(0,1000)
    }];
    row.updated_at=at;
    if(project.status!==statusBefore) return {error:'No se permite cambiar el status al registrar presentación',status:500};
    setDemoState(state); return {project,event:project.activity[project.activity.length-1]};
  }
  return {error:'Acción DF-001 no reconocida',status:400};
}

function workspaceData(){
  const state=getDemoState(), user=profileUser(), admin=user.role==='admin';
  const projects=state.tables.projects.map(r=>({...r.data,__serverUpdatedAt:r.updated_at}));
  const vehicles=dataRows(state,'vehicles');
  const companies=dataRows(state,'companies');
  const config=structuredClone(state.tables.config?.[0]?.data||{});
  if(config.notif)delete config.notif.resendKey;
  const audit=readDemoAudit();
  return {
    // LP-2027-QA-02 / H-01 (P-01a) -- paridad con api/get-workspace-data.js:
    // no-admin recibe sanitización explícita + removeSensitiveKeysDeep como
    // segunda capa, igual que la composición server-side. No amplía acceso.
    projects:admin?projects.map(p=>projectEconomicsResponseV2(p,user)):sanitizeProjectsForRole(projects,user).map(p=>projectEconomicsResponseV2(removeSensitiveKeysDeep(p,user),user)),
    vehicles:admin?vehicles:sanitizeVehiclesForRole(vehicles,user).map(v=>removeSensitiveKeysDeep(v,user)),
    companies:admin?companies:sanitizeCompaniesForRole(companies,user),
    config:admin?config:sanitizeConfigForRole(config,user),
    auditLog:admin?audit:[],
  };
}

function listInbox(){
  const state=getDemoState(), p=profileUser();
  let items=[...(state.tables.inbox_items||[])];
  if(p.role!=='admin') items=items.filter(x=>!isAuthorizationInbox2027(x)&&(x.created_by===p.email || x.assigned_to===p.email));
  items.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  const unreadCount=items.filter(x=>p.role==='admin'?!x.seen_by_admin_at:!x.seen_by_creator_at).length;
  return {items,unreadCount};
}

function createInbox(payload){
  const state=getDemoState(), p=profileUser();
  const type=payload.type||payload.tipo||'revision';
  const item={
    id:'demo-inbox-'+(globalThis.crypto?.randomUUID?.()||Date.now()), workspace_id:'demo-workspace-lp2027',
    type, status:'pendiente', project_id:payload.project_id||null, title:payload.title||'', message:payload.message||'',
    assigned_to:type==='proyecto_nuevo'?DEMO_APPROVER_EMAIL_V2:payload.assigned_to||null,
    created_by:p.email, created_at:new Date().toISOString(),
    seen_by_admin_at:p.role==='admin'?new Date().toISOString():null,
    seen_by_creator_at:p.role==='admin'?null:new Date().toISOString(),
    data:type==='proyecto_nuevo'?{...(payload.data||{}),accionSolicitada:'aprobar'}:payload.data||payload,
    history:[{accion:'creado',por:p.email,fecha:new Date().toISOString()}],
  };
  state.tables.inbox_items.push(item); setDemoState(state); return item;
}

function updateInbox(payload){
  const state=getDemoState(), p=profileUser(), rows=state.tables.inbox_items||[];
  if(payload.mark_seen){
    const ids=payload.mark_seen.all?null:new Set(payload.mark_seen.ids||[]);
    let n=0;
    for(const item of rows){
      if(ids && !ids.has(item.id)) continue;
      if(p.role==='admin') item.seen_by_admin_at=new Date().toISOString();
      else if(item.created_by===p.email || item.assigned_to===p.email) item.seen_by_creator_at=new Date().toISOString();
      n++;
    }
    setDemoState(state); return {updated:n};
  }
  if(payload.comment){
    const item=rows.find(x=>x.id===payload.comment.id);
    if(!item) return {error:'Pendiente demo no encontrado',status:404};
    if(p.role!=='admin'&&item.created_by!==p.email&&item.assigned_to!==p.email)return {error:'Sin acceso',status:403};
    item.data={...(item.data||{}),comments:[...(item.data?.comments||[]),{by:p.email,message:payload.comment.message,at:new Date().toISOString()}]};
    setDemoState(state); return {item};
  }
  if(payload.firma){
    const item=rows.find(x=>x.id===payload.firma.id);
    if(!item) return {error:'Pendiente demo no encontrado',status:404};
    if(isAuthorizationInbox2027(item)||item.type==='proyecto_nuevo') return {error:'Las decisiones DF-001 no admiten mutación por flujo de firma',status:403};
    item.data={...(item.data||{}),...payload.firma};
    if(payload.firma.cerrar) item.status='cerrado';
    setDemoState(state); return {item};
  }
  const item=rows.find(x=>x.id===payload.id);
  if(!item) return {error:'Pendiente demo no encontrado',status:404};
  if(isAuthorizationInbox2027(item)) return {error:'Las decisiones DF-001 solo se procesan por el manejador de autorización',status:403};
  if(payload.status&&p.role!=='admin')return {error:'Solo administrador puede decidir',status:403};
  if(item.type==='proyecto_nuevo'&&payload.status){
    if(!isDemoApproverV2(p))return {error:'Solo Santiago puede aprobar proyectos nuevos',status:403};
    if(['aprobado','rechazado','cerrado','cambios_solicitados'].includes(item.status))return {error:'Decisión final',status:409};
    if(!['aprobado','rechazado','cambios_solicitados'].includes(payload.status))return {error:'Decisión no válida',status:400};
    item.history=[...(item.history||[]),{accion:payload.status,por:p.email,fecha:new Date().toISOString(),comentario:payload.comentario||''}];
  }
  if(payload.status) item.status=payload.status;
  if(payload.comentario) item.data={...(item.data||{}),comentario:payload.comentario};
  setDemoState(state,{source:'Inbox',reason:payload.comentario||undefined}); return {item};
}

export async function handleDemoApiRequest(input,init={}){
  const base=typeof window!=='undefined'?window.location.origin:'https://demo.local';
  const url=new URL(typeof input==='string'?input:input.url,base);
  const path=url.pathname;
  const payload=bodyOf(init);
  const state=getDemoState(), user=profileUser();
  if(!user.role)return json({ok:false,error:'Cuenta inactiva'},403);

  if(path==='/api/get-workspace-data') return json({ok:true,data:workspaceData()});

  if(path==='/api/inbox-list'){
    const r=listInbox(); return json({ok:true,...r});
  }
  if(path==='/api/inbox-create'){
    const requested={type:payload.type||payload.tipo};
    if(requested.type==='proyecto_nuevo'&&!payload.project_id)return json({ok:false,error:'Falta proyecto'},400);
    if(isAuthorizationInbox2027(requested)) return json({ok:false,error:'Las solicitudes DF-001 solo se crean por el flujo de autorización'},403);
    return json({ok:true,item:createInbox(payload)});
  }
  if(path==='/api/inbox-update'){
    const r=payload.authorization?handleAuthorization(payload.authorization):updateInbox(payload);
    return r.error?json({ok:false,error:r.error},r.status):json({ok:true,...r});
  }

  if(path==='/api/save-company'){
    if(payload.entity==='directory_reminder'){
      try{const p=payload.payload||{};if(p.action==='create'&&!dataRows(state,'companies').some(c=>c.id===p.companyId))throw Error('Empresa no encontrada');const r=updateReminderV2(state.meta.directoryRemindersV2||[],user,p,new Date().toISOString(),globalThis.crypto?.randomUUID?.()||'reminder-'+Date.now()+'-'+Math.random());if(p.action!=='list'){state.meta.directoryRemindersV2=r.rows;setDemoState(state);}return json({ok:true,reminders:r.reminders,reminder:r.row});}catch(e){return json({ok:false,error:e.message},409);}
    }
    if(payload.entity==='company'){
      const incoming=payload.payload||{}, original=dataRows(state,'companies').find(x=>x.id===incoming.id);
      let safe;try{safe=sanitizeCompanyV2(original,sanitizeCompanyUpdateForRole(original,incoming,user),incoming,user);}catch(e){return json({ok:false,error:e.message},400);}
      upsertDataRow(state,'companies',safe); setDemoState(state); return json({ok:true,company:writeResponse('company',safe,user)});
    }
    if(payload.entity==='config'){
      const original=state.tables.config?.[0]?.data||{}, safe=sanitizeConfigUpdateForRole(original,payload.payload||{},user);
      state.tables.config=[{user_id:'demo-workspace-lp2027',data:safe,updated_at:new Date().toISOString()}];
      setDemoState(state); return json({ok:true,config:writeResponse('config',safe,user)});
    }
    return json({ok:false,error:'Falta entity ("company" o "config") en la solicitud'},400);
  }

  if(path==='/api/save-project'){
    if(payload.entity==='project'){
      const incoming=payload.payload||{}, original=dataRows(state,'projects').find(x=>x.id===incoming.id);
      const safe=copyCompanyRolesV2(copyStatusEvidenceV2(sanitizeProjectUpdateForRole(original,incoming,user),incoming),incoming,original,user);
      const stored=projectRow(state,incoming.id);
      if(stored&&Object.hasOwn(payload,'expected_updated_at')&&(payload.expected_updated_at||null)!==(stored.updated_at||null))
        return json({ok:false,code:'PROJECT_VERSION_CONFLICT',error:'El proyecto cambió. Actualiza antes de guardar.'},409);
      if(user.role!=='admin'&&Boolean(original?.archived)!==Boolean(incoming.archived))return json({ok:false,error:'Solo un administrador puede archivar'},403);
      delete safe.__serverUpdatedAt;
      if(original){
        if(Object.hasOwn(original,'folioProyecto'))safe.folioProyecto=original.folioProyecto;
        else delete safe.folioProyecto;
        const prior=(original.historicalNamesV2||[]).slice();
        if(original.name&&original.name!==safe.name)prior.push(original.name);
        if(prior.length)safe.historicalNamesV2=[...new Set(prior)];
        else delete safe.historicalNamesV2;
      }else{
        delete safe.historicalNamesV2;
        if(safe.folioProyecto&&state.tables.projects.some(r=>r.data.folioProyecto===safe.folioProyecto))
          return json({ok:false,error:'Folio ocupado. Actualiza la cartera antes de volver a intentar.'},409);
      }
      if(companyRolesChangedV2(original,safe)){const v=validateCompanyRolesV2(original,safe,dataRows(state,'companies'));if(!v.ok)return json({ok:false,error:v.error},409);}
      const statusGuard=validateProjectStatusSaveV2(original,safe,user);if(!statusGuard.ok)return json({ok:false,error:statusGuard.error},409);
      const guard=validateOCSaveV2(original,safe,user);if(!guard.ok)return json({ok:false,error:guard.error},409);
      for(const o of safe.ordenesCompra||[]){const old=(original?.ordenesCompra||[]).find(x=>x.id===o.id);if(o.ocStateV2==='confirmada'&&old?.ocStateV2==='firma'){const doc=o.signedDocumentV2;const obj=(state.meta.auditStorageObjects||[]).find(x=>x.bucket==='licitapro'&&x.path===doc?.url&&x.mime==='application/pdf'&&x.size>0);if(!obj)return json({ok:false,error:'No existe el PDF firmado en el almacenamiento demo'},409);}}
      const revision=new Date(Math.max(Date.now(),(Date.parse(stored?.updated_at)||0)+1)).toISOString();
      upsertDataRow(state,'projects',safe,{updated_at:revision});setDemoState(state);
      return json({ok:true,updated_at:revision,project:writeResponse('project',safe,user)});
    }
    if(payload.entity==='vehicle'){
      const incoming=payload.payload||{}, original=dataRows(state,'vehicles').find(x=>x.id===incoming.id);
      const safe=sanitizeVehicleUpdateForRole(original,incoming,user);
      upsertDataRow(state,'vehicles',safe,{project_id:safe.projectId}); setDemoState(state); return json({ok:true,vehicle:writeResponse('vehicle',safe,user)});
    }
    return json({ok:false,error:'Falta entity ("project" o "vehicle") en la solicitud'},400);
  }

  if(path==='/api/admin-users'){
    if(user.role!=='admin') return json({ok:false,error:'Solo administradores pueden gestionar usuarios'},403);
    if(payload.action==='list') return json({ok:true,data:state.tables.user_profiles||[]});
    if(payload.action==='update'){
      const target=(state.tables.user_profiles||[]).find(x=>x.id===payload.targetId);
      if(!target) return json({ok:false,error:'Usuario demo no encontrado'},404);
      // QA-04A / R-03: misma regla que api/admin-users.js (estado resultante).
      const econGuard=validateEconomicsOverride2027(target,{
       role:['admin','empleado'].includes(payload.role)?payload.role:undefined,
       economics_read:(payload.economics_read===null||typeof payload.economics_read==='boolean')?payload.economics_read:undefined,
       economics_write:(payload.economics_write===null||typeof payload.economics_write==='boolean')?payload.economics_write:undefined,
      });
      if(!econGuard.ok) return json({ok:false,error:econGuard.error},409);
      const policyGuard=validateUserMutationV2({actorId:user.id,target,changes:payload,profiles:state.tables.user_profiles||[]});
      if(!policyGuard.ok) return json({ok:false,error:policyGuard.error},409);
      if(typeof payload.active==='boolean') target.active=payload.active;
      if(['admin','empleado'].includes(payload.role)) target.role=payload.role;
      if(payload.economics_read===null) target.economics_read=null;
      else if(typeof payload.economics_read==='boolean') target.economics_read=payload.economics_read;
      if(payload.economics_write===null) target.economics_write=null;
      else if(typeof payload.economics_write==='boolean') target.economics_write=payload.economics_write;
      setDemoState(state); return json({ok:true,data:target});
    }
    return json({ok:false,error:'Acción no reconocida'},400);
  }

  if(path==='/api/send-email' || path==='/api/monthly-email'){
    state.meta.mailLog=[...(state.meta.mailLog||[]),{at:new Date().toISOString(),path,payload}];
    setDemoState(state);
    if(path==='/api/send-email' && typeof window!=='undefined' && typeof window.alert==='function') {
      queueMicrotask(()=>window.alert('Correo simulado — no enviado'));
    }
    return json({ok:true,status:200,resend:{id:'demo-no-send'},message:'Correo simulado — no enviado'});
  }

  if(path==='/api/ai-proxy'){
    state.meta.aiLog=[...(state.meta.aiLog||[]),{at:new Date().toISOString(),tipo:payload.tipo||'desconocido'}];
    setDemoState(state);
    return json({ok:false,error:'Agente Claude no disponible en preview aislado'},503);
  }

  return json({ok:false,error:'Endpoint demo no implementado: '+path},501);
}
