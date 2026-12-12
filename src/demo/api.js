// LP-2027-DEV-001 — handlers locales del preview demo. Ninguna red.
import {
  sanitizeProjectsForRole, sanitizeVehiclesForRole, sanitizeCompaniesForRole,
  sanitizeConfigForRole, removeSensitiveKeysDeep, sanitizeProjectUpdateForRole,
  sanitizeVehicleUpdateForRole, sanitizeCompanyUpdateForRole, sanitizeConfigUpdateForRole,
} from '../lib/data_sanitize.js';
import { getDemoState, setDemoState, getActiveDemoProfile } from './client.js';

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
function profileUser(){ const p=getActiveDemoProfile(); return {id:p.id,name:p.name,email:p.email,role:p.role,workspaceId:'demo-workspace-lp2027'}; }

function workspaceData(){
  const state=getDemoState(), user=profileUser(), admin=user.role==='admin';
  const projects=dataRows(state,'projects');
  const vehicles=dataRows(state,'vehicles');
  const companies=dataRows(state,'companies');
  const config=state.tables.config?.[0]?.data||{};
  const audit=dataRows(state,'audit_log');
  return {
    projects:admin?projects:sanitizeProjectsForRole(projects,user),
    vehicles:admin?vehicles:sanitizeVehiclesForRole(vehicles,user),
    companies:admin?companies:sanitizeCompaniesForRole(companies,user),
    config:admin?config:sanitizeConfigForRole(config,user),
    auditLog:admin?audit:removeSensitiveKeysDeep(audit),
  };
}

function listInbox(){
  const state=getDemoState(), p=getActiveDemoProfile();
  let items=[...(state.tables.inbox_items||[])];
  if(p.role!=='admin') items=items.filter(x=>x.created_by===p.email || x.assigned_to===p.email);
  items.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  const unreadCount=items.filter(x=>p.role==='admin'?!x.seen_by_admin_at:!x.seen_by_creator_at).length;
  return {items,unreadCount};
}

function createInbox(payload){
  const state=getDemoState(), p=getActiveDemoProfile();
  const item={
    id:'demo-inbox-'+Date.now(), workspace_id:'demo-workspace-lp2027',
    type:payload.type||payload.tipo||'revision', status:'pendiente',
    created_by:p.email, created_at:new Date().toISOString(),
    seen_by_admin_at:p.role==='admin'?new Date().toISOString():null,
    seen_by_creator_at:p.role==='admin'?null:new Date().toISOString(),
    data:payload.data||payload,
  };
  state.tables.inbox_items.push(item); setDemoState(state); return item;
}

function updateInbox(payload){
  const state=getDemoState(), p=getActiveDemoProfile(), rows=state.tables.inbox_items||[];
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
    item.data={...(item.data||{}),comments:[...(item.data?.comments||[]),{by:p.email,message:payload.comment.message,at:new Date().toISOString()}]};
    setDemoState(state); return {item};
  }
  if(payload.firma){
    const item=rows.find(x=>x.id===payload.firma.id);
    if(!item) return {error:'Pendiente demo no encontrado',status:404};
    item.data={...(item.data||{}),...payload.firma};
    if(payload.firma.cerrar) item.status='cerrado';
    setDemoState(state); return {item};
  }
  const item=rows.find(x=>x.id===payload.id);
  if(!item) return {error:'Pendiente demo no encontrado',status:404};
  if(payload.status) item.status=payload.status;
  if(payload.comentario) item.data={...(item.data||{}),comentario:payload.comentario};
  setDemoState(state); return {item};
}

export async function handleDemoApiRequest(input,init={}){
  const base=typeof window!=='undefined'?window.location.origin:'https://demo.local';
  const url=new URL(typeof input==='string'?input:input.url,base);
  const path=url.pathname;
  const payload=bodyOf(init);
  const state=getDemoState(), user=profileUser();

  if(path==='/api/get-workspace-data') return json({ok:true,data:workspaceData()});

  if(path==='/api/inbox-list'){
    const r=listInbox(); return json({ok:true,...r});
  }
  if(path==='/api/inbox-create') return json({ok:true,item:createInbox(payload)});
  if(path==='/api/inbox-update'){
    const r=updateInbox(payload); return r.error?json({ok:false,error:r.error},r.status):json({ok:true,...r});
  }

  if(path==='/api/save-company'){
    if(payload.entity==='company'){
      const incoming=payload.payload||{}, original=dataRows(state,'companies').find(x=>x.id===incoming.id);
      const safe=sanitizeCompanyUpdateForRole(original,incoming,user);
      upsertDataRow(state,'companies',safe); setDemoState(state); return json({ok:true,company:safe});
    }
    if(payload.entity==='config'){
      const original=state.tables.config?.[0]?.data||{}, safe=sanitizeConfigUpdateForRole(original,payload.payload||{},user);
      state.tables.config=[{user_id:'demo-workspace-lp2027',data:safe,updated_at:new Date().toISOString()}];
      setDemoState(state); return json({ok:true,config:safe});
    }
    return json({ok:false,error:'Falta entity ("company" o "config") en la solicitud'},400);
  }

  if(path==='/api/save-project'){
    if(payload.entity==='project'){
      const incoming=payload.payload||{}, original=dataRows(state,'projects').find(x=>x.id===incoming.id);
      const safe=sanitizeProjectUpdateForRole(original,incoming,user);
      upsertDataRow(state,'projects',safe); setDemoState(state); return json({ok:true,project:safe});
    }
    if(payload.entity==='vehicle'){
      const incoming=payload.payload||{}, original=dataRows(state,'vehicles').find(x=>x.id===incoming.id);
      const safe=sanitizeVehicleUpdateForRole(original,incoming,user);
      upsertDataRow(state,'vehicles',safe,{project_id:safe.projectId}); setDemoState(state); return json({ok:true,vehicle:safe});
    }
    return json({ok:false,error:'Falta entity ("project" o "vehicle") en la solicitud'},400);
  }

  if(path==='/api/admin-users'){
    if(user.role!=='admin') return json({ok:false,error:'Solo administradores pueden gestionar usuarios'},403);
    if(payload.action==='list') return json({ok:true,data:state.tables.user_profiles||[]});
    if(payload.action==='update'){
      const target=(state.tables.user_profiles||[]).find(x=>x.id===payload.targetId);
      if(!target) return json({ok:false,error:'Usuario demo no encontrado'},404);
      if(typeof payload.active==='boolean') target.active=payload.active;
      if(['admin','empleado'].includes(payload.role)) target.role=payload.role;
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
