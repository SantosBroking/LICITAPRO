// LP-2027-DEV-003D — adaptador productivo escrito pero inactivo.
import { getPermissions } from './permissions.js';
import { newCotizacion } from './calc.js';
import { projectHasQuote2027 } from './commercial2027.js';
import { LP2027_COMMERCIAL_PERSISTENCE,LP2027_COMMERCIAL_UNAVAILABLE } from './commercial_persistence2027.js';

const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const toRecord=row=>row?({
  id:row.id,sociedad:row.sociedad||'',clienteNombre:row.client_name||'',clienteNotas:row.client_notes||'',
  cotizacion:clone(row.draft||{}),createdBy:row.created_by||'',createdAt:row.created_at,updatedAt:row.updated_at,
  linkedProjectId:row.linked_project_id||null,history:clone(row.history||[]),
}):null;
const denied=(user,enabled)=>{
  if(!getPermissions(user).isAdmin)return {ok:false,error:'no autorizado'};
  if(!enabled)return {ok:false,error:LP2027_COMMERCIAL_UNAVAILABLE};
  return null;
};

export function createQuoteStoreSupabase2027({client,enabled=LP2027_COMMERCIAL_PERSISTENCE,now=()=>new Date().toISOString()}={}){
  if(!client)throw new Error('Supabase client requerido');
  return {
    async list(user,sociedad){
      const no=denied(user,enabled); if(no)return {...no,data:[]};
      let q=client.from('quote').select('id,sociedad,client_name,client_notes,draft,created_by,created_at,updated_at,linked_project_id,history')
        .eq('origin','lp2027').eq('lp_kind','standalone');
      if(sociedad)q=q.eq('sociedad',sociedad);
      const {data,error}=await q.order('created_at',{ascending:false});
      if(error)return {ok:false,error:error.message,data:[]};
      return {ok:true,data:(data||[]).map(toRecord)};
    },
    async get(user,id){
      const no=denied(user,enabled); if(no)return {...no,data:null};
      const {data,error}=await client.from('quote').select('id,sociedad,client_name,client_notes,draft,created_by,created_at,updated_at,linked_project_id,history')
        .eq('origin','lp2027').eq('id',id).maybeSingle();
      if(error)return {ok:false,error:error.message,data:null};
      return data?{ok:true,data:toRecord(data)}:{ok:false,error:'cotización no encontrada',data:null};
    },
    async create(user,input={}){
      const no=denied(user,enabled); if(no)return {...no,data:null};
      const draft=input.cotizacion?clone(input.cotizacion):newCotizacion();
      const row={origin:'lp2027',lp_kind:'standalone',sociedad:input.sociedad||'',client_name:input.clienteNombre||'',client_notes:input.clienteNotas||'',draft,linked_project_id:null,history:[],created_by:user.id||null,updated_by:user.id||null};
      const {data,error}=await client.from('quote').insert(row).select('id,sociedad,client_name,client_notes,draft,created_by,created_at,updated_at,linked_project_id,history').single();
      if(error)return {ok:false,error:error.message,data:null};
      return {ok:true,data:toRecord(data)};
    },
    async update(user,id,patch={}){
      const no=denied(user,enabled); if(no)return {...no,data:null};
      const values={updated_at:now(),updated_by:user.id||null};
      if(Object.prototype.hasOwnProperty.call(patch,'sociedad'))values.sociedad=patch.sociedad;
      if(Object.prototype.hasOwnProperty.call(patch,'clienteNombre'))values.client_name=patch.clienteNombre;
      if(Object.prototype.hasOwnProperty.call(patch,'clienteNotas'))values.client_notes=patch.clienteNotas;
      if(Object.prototype.hasOwnProperty.call(patch,'cotizacion')){ values.draft=clone(patch.cotizacion); if(patch.cotizacion?.quoteUid)values.quote_uid=patch.cotizacion.quoteUid; }
      if(Object.prototype.hasOwnProperty.call(patch,'history'))values.history=clone(patch.history);
      const {data,error}=await client.from('quote').update(values).eq('origin','lp2027').eq('lp_kind','standalone').eq('id',id).is('linked_project_id',null)
        .select('id,sociedad,client_name,client_notes,draft,created_by,created_at,updated_at,linked_project_id,history').maybeSingle();
      if(error)return {ok:false,error:error.message,data:null};
      return data?{ok:true,data:toRecord(data)}:{ok:false,error:'cotización no encontrada o vinculada',data:null};
    },
    async linkToProject(user,id,project){
      const no=denied(user,enabled); if(no)return {...no,quote:null,project:null};
      if(!project?.id)return {ok:false,error:'proyecto inválido',quote:null,project:null};
      if(projectHasQuote2027(project))return {ok:false,error:'El proyecto ya tiene una cotización.',quote:null,project:clone(project)};
      const got=await this.get(user,id);
      if(!got.ok)return {...got,quote:null,project:null};
      if(got.data.linkedProjectId)return {ok:false,error:'cotización ya vinculada',quote:got.data,project:null};
      const event={action:'linked',projectId:project.id,by:user.email||user.name||user.id||'admin',at:now()};
      const {data,error}=await client.from('quote').update({linked_project_id:project.id,history:[...(got.data.history||[]),event],updated_at:now(),updated_by:user.id||null})
        .eq('origin','lp2027').eq('id',id).is('linked_project_id',null)
        .select('id,sociedad,client_name,client_notes,draft,created_by,created_at,updated_at,linked_project_id,history').maybeSingle();
      if(error||!data)return {ok:false,error:error?.message||'No se pudo vincular',quote:null,project:null};
      const quote=toRecord(data),cot=quote.cotizacion;
      return {ok:true,quote:{...quote,cotizacion:cot},project:{...project,cotizacion:cot}};
    }
  };
}
