import {explicitProjectionDefaultsV2} from './quote_profit_v2.js';
// LP-2027-DEV-003B — adaptador de versiones congeladas, solo demo.
import { RUNTIME } from './runtime.js';
import { getPermissions } from './permissions.js';
import { getDemoState,setDemoState } from '../demo/client.js';
import { deepClone2027,deepFreeze2027 } from './integrity2027.js';
import { buildFreezePreview2027,buildPdfContext2027,buildFrozenVersion2027,draftFromFrozenVersion2027 } from './quote_version_model2027.js';

export const VERSION_STORE_UNAVAILABLE='no disponible — pendiente de 003D';
export const VERSION_STORE_UNAUTHORIZED='no autorizado';

const defaultUuid=()=>globalThis.crypto?.randomUUID?.()||('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
  const r=Math.random()*16|0,v=c==='x'?r:(r&3|8);return v.toString(16);
}));

export function canUseQuoteVersions2027(user,runtime=RUNTIME){
  return runtime!=='production'&&getPermissions(user).isAdmin;
}

export function createQuoteVersions2027({
  runtime=RUNTIME,getState=getDemoState,setState=setDemoState,
  now=()=>new Date().toISOString(),uuidFactory=defaultUuid,
}={}){
  const locks=new Map();
  const guard=user=>{
    if(!getPermissions(user).isAdmin) return {ok:false,error:VERSION_STORE_UNAUTHORIZED};
    if(runtime==='production') return {ok:false,error:VERSION_STORE_UNAVAILABLE};
    return null;
  };
  const table=state=>{
    state.tables=state.tables||{};
    return state.tables.quote_versions||(state.tables.quote_versions=[]);
  };
  const runLocked=(key,fn)=>{
    const prior=locks.get(key)||Promise.resolve();
    const next=prior.then(fn,fn);
    locks.set(key,next.catch(()=>{}));
    return next;
  };
  return {
    list(user,quoteUid){
      const denied=guard(user); if(denied) return {...denied,data:[]};
      const rows=table(getState()).filter(v=>v.quoteUid===quoteUid).sort((a,b)=>a.number-b.number);
      rows.forEach(deepFreeze2027);
      return {ok:true,data:deepClone2027(rows)};
    },
    get(user,quoteUid,number){
      const denied=guard(user); if(denied) return {...denied,data:null};
      const row=table(getState()).find(v=>v.quoteUid===quoteUid&&v.number===Number(number));
      if(row) deepFreeze2027(row);
      return row?{ok:true,data:deepClone2027(row)}:{ok:false,error:'versión no encontrada',data:null};
    },
    freeze(user,args={}){
      const denied=guard(user); if(denied) return Promise.resolve({...denied,data:null});
      const draftCot=explicitProjectionDefaultsV2(deepClone2027(args.cot||{}));
      if(!draftCot.quoteUid) draftCot.quoteUid=uuidFactory();
      const quoteUid=draftCot.quoteUid;
      return runLocked(quoteUid,async()=>{
        const state=getState(),rows=table(state),existing=rows.filter(v=>v.quoteUid===quoteUid);
        const number=existing.reduce((m,v)=>Math.max(m,Number(v.number)||0),0)+1;
        const basedOn=Number.isInteger(draftCot.basedOn)?draftCot.basedOn:null;
        const previewCot=deepClone2027(draftCot); previewCot.version='V'+number;
        const preview=buildFreezePreview2027(previewCot);
        const pdfContext=buildPdfContext2027({cot:previewCot,config:args.config,companyObj:args.companyObj});
        if(typeof args.buildPdf!=='function') return {ok:false,error:'buildPdf requerido',data:null};
        const built=await args.buildPdf({cot:previewCot,calc:preview.calc,pdfContext,number,label:'V'+number});
        if(!built?.html) return {ok:false,error:'No se pudo construir el PDF congelado',data:null};
        const version=buildFrozenVersion2027({
          cot:draftCot,number,frozenAt:now(),frozenBy:user?.email||user?.name||user?.id||'admin',
          basedOn,note:args.note||'',pdfContext,pdfClienteHtml:built.html
        });
        deepFreeze2027(version);
        rows.push(version);
        setState(state);
        return {ok:true,data:deepClone2027(version),draftCot:deepClone2027(draftCot),preview};
      });
    },
    draftFrom(user,args={}){
      const denied=guard(user); if(denied) return {...denied,data:null};
      const rows=table(getState()).filter(v=>v.quoteUid===args.quoteUid).sort((a,b)=>a.number-b.number);
      const version=rows.find(v=>v.number===Number(args.number));
      if(!version) return {ok:false,error:'versión no encontrada',data:null};
      const latest=rows[rows.length-1]||null;
      const result=draftFromFrozenVersion2027({
        version,latestVersion:latest,currentCot:args.currentCot,currentHistory:args.currentHistory||[],
        user,at:now()
      });
      return {ok:true,data:result};
    }
  };
}

export const quoteVersions2027=createQuoteVersions2027();
