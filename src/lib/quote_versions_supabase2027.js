import {explicitProjectionDefaultsV2} from './quote_profit_v2.js';
// LP-2027-DEV-003D — versiones productivas sobre quote_version; inactivas por bandera.
import { getPermissions } from './permissions.js';
import { deepClone2027 } from './integrity2027.js';
import { buildFreezePreview2027,buildPdfContext2027,buildFrozenVersion2027,draftFromFrozenVersion2027 } from './quote_version_model2027.js';
import { LP2027_COMMERCIAL_PERSISTENCE,LP2027_COMMERCIAL_UNAVAILABLE } from './commercial_persistence2027.js';

const no=(user,enabled)=>{
  if(!getPermissions(user).isAdmin)return {ok:false,error:'no autorizado'};
  if(!enabled)return {ok:false,error:LP2027_COMMERCIAL_UNAVAILABLE};
  return null;
};
const fromRow=row=>row?({
  quoteUid:row.quote_uid,number:Number(row.version_number),label:'V'+row.version_number,
  frozenAt:row.snapshot?.__lp?.frozenAt||row.frozen_at,frozenBy:row.snapshot?.__lp?.frozenBy||row.frozen_by,basedOn:row.based_on,note:row.snapshot?.note||'',
  snapshot:deepClone2027(row.snapshot||{}),integrity:row.integrity,
  states:{frozen:true,authorization:'no_iniciada',presented:false},
  pdfArtifact:{ref:row.pdf_html_ref||null,sha256:row.pdf_html_sha256||null},
}):null;

export function createQuoteVersionsSupabase2027({client,enabled=LP2027_COMMERCIAL_PERSISTENCE,uuidFactory=()=>crypto.randomUUID()}={}){
  if(!client)throw new Error('Supabase client requerido');
  return {
    async list(user,quoteUid){
      const d=no(user,enabled);if(d)return {...d,data:[]};
      const {data,error}=await client.from('quote_version')
        .select('quote_uid,version_number,snapshot,integrity,engine_ref,frozen_by,frozen_at,based_on,pdf_html_ref,pdf_html_sha256')
        .eq('origin','lp2027').eq('quote_uid',quoteUid).order('version_number',{ascending:true});
      if(error)return {ok:false,error:error.message,data:[]};
      return {ok:true,data:(data||[]).map(fromRow)};
    },
    async get(user,quoteUid,number){
      const d=no(user,enabled);if(d)return {...d,data:null};
      const {data,error}=await client.from('quote_version')
        .select('quote_uid,version_number,snapshot,integrity,engine_ref,frozen_by,frozen_at,based_on,pdf_html_ref,pdf_html_sha256')
        .eq('origin','lp2027').eq('quote_uid',quoteUid).eq('version_number',Number(number)).maybeSingle();
      if(error)return {ok:false,error:error.message,data:null};
      return data?{ok:true,data:fromRow(data)}:{ok:false,error:'versión no encontrada',data:null};
    },
    async freeze(user,args={}){
      const d=no(user,enabled);if(d)return {...d,data:null};
      const draftCot=explicitProjectionDefaultsV2(deepClone2027(args.cot||{}));
      if(!draftCot.quoteUid)draftCot.quoteUid=uuidFactory();
      const current=await client.from('quote').update({quote_uid:draftCot.quoteUid,draft:draftCot,updated_by:user.id||null})
        .eq('origin','lp2027').eq('id',args.quoteId).select('id,quote_uid').maybeSingle();
      if(current.error||!current.data)return {ok:false,error:current.error?.message||'No se pudo fijar quote_uid',data:null};
      const artifact=args.pdfArtifact||{};
      if((artifact.ref&&!artifact.sha256)||(!artifact.ref&&artifact.sha256))return {ok:false,error:'referencia/hash HTML incompletos',data:null};
      const preview=buildFreezePreview2027(draftCot);
      const pdfContext=buildPdfContext2027({cot:draftCot,config:args.config,companyObj:args.companyObj});
      const frozenAt=args.frozenAt||new Date().toISOString();
      const logical=buildFrozenVersion2027({cot:draftCot,number:1,frozenAt,frozenBy:user.id||user.email||'',basedOn:Number.isInteger(draftCot.basedOn)?draftCot.basedOn:null,note:args.note||'',pdfContext,pdfClienteHtml:''});
      const snapshot=deepClone2027(logical.snapshot); delete snapshot.pdfClienteHtml; snapshot.note=args.note||'';
      if(artifact.ref)snapshot.pdfArtifact={ref:artifact.ref,sha256:String(artifact.sha256).toLowerCase()};
      const {data,error}=await client.rpc('lp_freeze_quote_version',{
        p_quote_uid:draftCot.quoteUid,p_snapshot:snapshot,p_integrity:null,p_engine_ref:logical.snapshot.engineRef,
        p_frozen_by:user.id||null,p_frozen_at:frozenAt,
        p_based_on:Number.isInteger(draftCot.basedOn)?draftCot.basedOn:null,
        p_pdf_html_ref:artifact.ref||null,p_pdf_html_sha256:artifact.sha256||null,
      });
      if(error)return {ok:false,error:error.message,data:null};
      const row=Array.isArray(data)?data[0]:data;
      const got=await this.get(user,draftCot.quoteUid,row?.number);
      return got.ok?{ok:true,data:got.data,draftCot,preview}:{...got,draftCot,preview};
    },
    async draftFrom(user,args={}){
      const d=no(user,enabled);if(d)return {...d,data:null};
      const all=await this.list(user,args.quoteUid);if(!all.ok)return all;
      const version=all.data.find(v=>v.number===Number(args.number));
      if(!version)return {ok:false,error:'versión no encontrada',data:null};
      const latest=all.data[all.data.length-1]||null;
      return {ok:true,data:draftFromFrozenVersion2027({version,latestVersion:latest,currentCot:args.currentCot,currentHistory:args.currentHistory||[],user,at:new Date().toISOString()})};
    }
  };
}
