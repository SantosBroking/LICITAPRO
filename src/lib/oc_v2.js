// B4: explicit IVA basis, append-only transition history. No historical inference.
export const OC_STATES_V2=['borrador','firma','confirmada','en_expediente','cancelada','sustituida'];
export const OC_LABEL_V2={borrador:'Borrador',firma:'Firma',confirmada:'Confirmada',en_expediente:'En expediente',cancelada:'Cancelada',sustituida:'Sustituida'};
const cents=v=>Math.round((v+Number.EPSILON)*100);
const money=c=>c/100;
export function ocPriceV2(price,qty,basis,rate=.16){
 if(!['incluye_iva','mas_iva'].includes(basis)||price==null||price===''||qty==null||qty===''||!Number.isFinite(Number(price))||Number(price)<0||!Number.isFinite(Number(qty))||Number(qty)<=0||!Number.isFinite(rate)||rate<0||rate>1)return null;
 const amount=cents(Number(price)*Number(qty));
 const base=basis==='incluye_iva'?Math.round(amount/(1+rate)):amount;
 const tax=basis==='incluye_iva'?amount-base:Math.round(base*rate);
 return {subtotal:money(base),iva:money(tax),total:money(base+tax)};
}
export function ocAmountsV2(oc={}){
 const lines=(oc.partidas||[]).map(p=>({...p,breakdown:ocPriceV2(p.precioUnit,p.cantidad,p.ivaBasis,p.ivaRate??.16)}));
 const known=lines.length>0&&lines.every(l=>l.breakdown);
 return {known,lines,subtotal:known?money(lines.reduce((s,l)=>s+cents(l.breakdown.subtotal),0)):null,iva:known?money(lines.reduce((s,l)=>s+cents(l.breakdown.iva),0)):null,total:known?money(lines.reduce((s,l)=>s+cents(l.breakdown.total),0)):null};
}
const allowed={borrador:['firma','cancelada'],firma:['borrador','confirmada','cancelada','sustituida'],confirmada:['en_expediente','cancelada','sustituida'],en_expediente:['cancelada','sustituida'],cancelada:[],sustituida:[]};
export function isOcSignerV2(user){
 return user?.role==='admin'&&user.active!==false&&(['demo-santiago','demo-mauricio-admin','demo-luis-eduardo'].includes(user.id)||user.ocSigner===true);
}
export function transitionOCV2(project,ocId,to,user,{reason='',signedDocument=null,replacementId=null,at=new Date().toISOString()}={}){
 const rows=project.ordenesCompra||[],oc=rows.find(o=>o.id===ocId);
 if(!oc||!OC_STATES_V2.includes(oc.ocStateV2))throw Error('OC histórica: validar estado antes de modificar');
 if(!allowed[oc.ocStateV2].includes(to))throw Error('Transición no permitida');
 if(user?.role!=='admin'||user.active===false)throw Error('Administrador requerido');
 if(oc.ocStateV2==='borrador'&&oc.createdByV2!==user.id)throw Error('Solo el creador gestiona su borrador');
 if(to==='firma'&&!ocAmountsV2(oc).known)throw Error('Confirma el IVA de todas las partidas');
 if(['borrador','cancelada','sustituida'].includes(to)&&!String(reason).trim())throw Error('Motivo obligatorio');
 if(to==='confirmada'&&(!isOcSignerV2(user)||!signedDocument?.url||!signedDocument?.name))throw Error('Firmante autorizado y documento firmado requeridos');
 const replacement=rows.find(x=>x.id===replacementId);
 if(to==='sustituida'&&(!replacement||replacement.id===ocId||replacement.ocStateV2!=='borrador'||replacement.sustituye||replacement.sustituida_por))throw Error('Selecciona una OC nueva en borrador sin vínculo previo');
 const event={actorId:user.id,actorName:user.name||user.email,at,from:oc.ocStateV2,to,reason:String(reason).trim()||'Transición confirmada',signedDocument:to==='confirmada'?signedDocument:null};
 const next={...oc,ocStateV2:to,ocHistoryV2:[...(oc.ocHistoryV2||[]),event]};
 if(to==='confirmada')next.signedDocumentV2={...signedDocument,version:(oc.signedDocumentV2?.version||0)+1};
 if(to==='sustituida')next.sustituida_por=replacementId;
 return {...project,ordenesCompra:rows.map(o=>o.id===ocId?next:to==='sustituida'&&o.id===replacementId?{...o,sustituye:ocId}:o)};
}
// Existing signed evidence and orders are never dropped, even by generic project save.
export function validateOCSaveV2(before,after,user){
 const old=before?.ordenesCompra||[],next=after?.ordenesCompra||[];
 for(const o of old){
  const n=next.find(x=>x.id===o.id);
  if(!n)return {ok:false,error:'No se permite eliminar órdenes de compra'};
  if(!o.ocStateV2&&JSON.stringify(o)!==JSON.stringify(n))return {ok:false,error:'OC histórica requiere validación V-01–V-03'};
  if(o.ocStateV2&&JSON.stringify(o)!==JSON.stringify(n)){
   const e=n.ocHistoryV2?.at(-1);
   if(o.ocStateV2===n.ocStateV2){
    if(o.ocStateV2!=='borrador'||o.createdByV2!==user.id)return {ok:false,error:'OC fuera de borrador no editable'};
   }else{
    try{const expected=transitionOCV2(before,o.id,n.ocStateV2,user,{reason:e?.reason,signedDocument:e?.signedDocument,replacementId:n.sustituida_por,at:e?.at}).ordenesCompra.find(x=>x.id===o.id);
     if(JSON.stringify(expected)!==JSON.stringify(n))return {ok:false,error:'Transición o historial de OC alterado'};
    }catch(err){return {ok:false,error:err.message};}
   }
  }
 }
 for(const n of next.filter(n=>!old.some(o=>o.id===n.id))){
  if(user?.role!=='admin'||n.ocStateV2!=='borrador'||n.createdByV2!==user.id||!ocAmountsV2(n).known)return {ok:false,error:'Nueva OC requiere borrador, creador e IVA explícito'};
 }
 return {ok:true};
}
