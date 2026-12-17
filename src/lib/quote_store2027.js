// LP-2027-DEV-003A — cotizaciones independientes: solo demo, admin-only, fail-closed en producción.
import { RUNTIME } from './runtime.js';
import { getPermissions } from './permissions.js';
import { newCotizacion } from './calc.js';
import { projectHasQuote2027 } from './commercial2027.js';
import { getDemoState, setDemoState } from '../demo/client.js';

export const QUOTE_STORE_UNAVAILABLE='no disponible — pendiente de 003D';
export const QUOTE_STORE_UNAUTHORIZED='no autorizado';

const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const defaultId=()=>('quote-'+Date.now()+'-'+Math.random().toString(36).slice(2,8));

export function canUseStandaloneQuotes2027(user,runtime=RUNTIME){
  return runtime!=='production'&&getPermissions(user).isAdmin;
}

export function createQuoteStore2027({
  runtime=RUNTIME,
  getState=getDemoState,
  setState=setDemoState,
  now=()=>new Date().toISOString(),
  idFactory=defaultId,
}={}){
  const guard=user=>{
    if(!getPermissions(user).isAdmin) return {ok:false,error:QUOTE_STORE_UNAUTHORIZED};
    if(runtime==='production') return {ok:false,error:QUOTE_STORE_UNAVAILABLE};
    return null;
  };
  const table=state=>{
    state.tables=state.tables||{};
    return state.tables.quotes_standalone||(state.tables.quotes_standalone=[]);
  };
  const persistRecord=(state,record)=>{
    const rows=table(state),idx=rows.findIndex(x=>x.id===record.id);
    if(idx>=0) rows[idx]=clone(record); else rows.push(clone(record));
    setState(state);
  };

  return {
    list(user){
      const denied=guard(user); if(denied) return {...denied,data:[]};
      const state=getState();
      return {ok:true,data:clone(table(state))};
    },
    get(user,id){
      const denied=guard(user); if(denied) return {...denied,data:null};
      const row=table(getState()).find(x=>x.id===id);
      return row?{ok:true,data:clone(row)}:{ok:false,error:'cotización no encontrada',data:null};
    },
    create(user,input={}){
      const denied=guard(user); if(denied) return {...denied,data:null};
      const stamp=now();
      const record={
        id:idFactory(),
        sociedad:input.sociedad||'',
        clienteNombre:input.clienteNombre||'',
        clienteNotas:input.clienteNotas||'',
        cotizacion:newCotizacion(),
        createdBy:user.email||user.name||user.id||'admin',
        createdAt:stamp,updatedAt:stamp,
        linkedProjectId:null,
        history:[],
      };
      const state=getState(); persistRecord(state,record);
      return {ok:true,data:clone(record)};
    },
    update(user,id,patch={}){
      const denied=guard(user); if(denied) return {...denied,data:null};
      const state=getState(),rows=table(state),idx=rows.findIndex(x=>x.id===id);
      if(idx<0) return {ok:false,error:'cotización no encontrada',data:null};
      if(rows[idx].linkedProjectId) return {ok:false,error:'cotización vinculada — solo lectura',data:clone(rows[idx])};
      const allowed={};
      for(const k of ['sociedad','clienteNombre','clienteNotas','cotizacion','history']) if(Object.prototype.hasOwnProperty.call(patch,k)) allowed[k]=patch[k];
      const updated={...rows[idx],...clone(allowed),updatedAt:now()};
      rows[idx]=clone(updated); setState(state);
      return {ok:true,data:clone(updated)};
    },
    linkToProject(user,id,project){
      const denied=guard(user); if(denied) return {...denied,quote:null,project:null};
      if(!project?.id) return {ok:false,error:'proyecto inválido',quote:null,project:null};
      const state=getState(),rows=table(state),idx=rows.findIndex(x=>x.id===id);
      if(idx<0) return {ok:false,error:'cotización no encontrada',quote:null,project:null};
      const current=rows[idx];
      if(current.linkedProjectId) return {ok:false,error:'cotización ya vinculada',quote:clone(current),project:null};
      if(projectHasQuote2027(project)) return {ok:false,error:'El proyecto ya tiene una cotización. Reemplazarla, mantener ambas o permitir múltiples cotizaciones requiere decisión de Santiago y diseño 003B.',quote:clone(current),project:clone(project)};
      const stamp=now();
      // La misma referencia lógica de cotización se entrega a ambos objetos antes de persistir.
      const cot=current.cotizacion;
      const updatedQuote={...current,linkedProjectId:project.id,updatedAt:stamp,history:[...(current.history||[]),{action:'linked',projectId:project.id,by:user.email||user.name||user.id||'admin',at:stamp}],cotizacion:cot};
      const updatedProject={...project,cotizacion:cot};
      rows[idx]=clone(updatedQuote); setState(state);
      return {ok:true,quote:updatedQuote,project:updatedProject};
    }
  };
}

export const quoteStore2027=createQuoteStore2027();
