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
 if(!Number.isFinite(Date.parse(at)))throw Error('Fecha de transición inválida');
 if(!oc||!OC_STATES_V2.includes(oc.ocStateV2))throw Error('OC histórica: validar estado antes de modificar');
 if(!allowed[oc.ocStateV2].includes(to))throw Error('Transición no permitida');
 if(user?.role!=='admin'||user.active===false)throw Error('Administrador requerido');
 if(oc.ocStateV2==='borrador'&&oc.createdByV2!==user.id)throw Error('Solo el creador gestiona su borrador');
 if(to==='firma'&&!ocAmountsV2(oc).known)throw Error('Confirma el IVA de todas las partidas');
 if(['borrador','cancelada','sustituida'].includes(to)&&!String(reason).trim())throw Error('Motivo obligatorio');
 if(to==='confirmada'&&(!isOcSignerV2(user)||!signedDocument?.url||!signedDocument?.name))throw Error('Firmante autorizado y documento firmado requeridos');
 const replacement=rows.find(x=>x.id===replacementId);
 if(to==='sustituida'&&(!replacement||replacement.id===ocId||replacement.ocStateV2!=='borrador'||replacement.sustituye||replacement.sustituida_por||!ocAmountsV2(replacement).known))throw Error('Selecciona una OC nueva en borrador sin vínculo previo');
 const event={actorId:user.id,actorName:user.name||user.email,at,from:oc.ocStateV2,to,reason:String(reason).trim()||'Transición confirmada',signedDocument:to==='confirmada'?signedDocument:null};
 const next={...oc,ocStateV2:to,ocHistoryV2:[...(oc.ocHistoryV2||[]),event]};
 if(to==='confirmada')next.signedDocumentV2={...signedDocument,version:(oc.signedDocumentV2?.version||0)+1};
 if(to==='sustituida')next.sustituida_por=replacementId;
 return {...project,ordenesCompra:rows.map(o=>o.id===ocId?next:to==='sustituida'&&o.id===replacementId?{...o,sustituye:ocId}:o)};
}
// Existing signed evidence and orders are never dropped, even by generic project save.
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const same=(a,b)=>stable(a)===stable(b);
function validPrices(o){
 return ocAmountsV2(o).known&&(o.partidas||[]).every(p=>{
  const b=ocPriceV2(p.precioUnit,p.cantidad,p.ivaBasis,p.ivaRate??.16);
  return b&&['subtotal','iva','total'].every(k=>p[k]===undefined||p[k]===b[k]);
 });
}
export function validateOCSaveV2(before,after,user){
 const old=before?.ordenesCompra||[],next=after?.ordenesCompra||[];
 const fail=error=>({ok:false,error});
 for(const doc of (before?.firmas||[]).filter(d=>d.tipo==='oc'&&d.archivoFirmado)){const kept=(after?.firmas||[]).find(x=>x.id===doc.id);if(!kept||!same(kept.archivoFirmado,doc.archivoFirmado))return fail('No se puede eliminar o reemplazar un documento OC firmado histórico');}
 if(new Set(next.map(x=>x.id)).size!==next.length||next.some(x=>!x.id))return fail('Identificador de OC inválido o duplicado');
 if(old.some(x=>!next.some(n=>n.id===x.id)))return fail('No se permite eliminar órdenes de compra');
 const transitions=old.filter(o=>o.ocStateV2&&next.find(n=>n.id===o.id).ocStateV2!==o.ocStateV2);
 let expected=before;
 if(transitions.length>1)return fail('Una transición de OC por guardado');
 if(transitions.length){
  const o=transitions[0],n=next.find(x=>x.id===o.id),e=n.ocHistoryV2?.at(-1);
  if(!e?.at||!e?.actorId)return fail('Falta evidencia de transición');
  try{expected=transitionOCV2(before,o.id,n.ocStateV2,user,{reason:e.reason,signedDocument:e.signedDocument,replacementId:n.sustituida_por,at:e.at});}catch(err){return fail(err.message);}
  if(!same(expected.ordenesCompra,next))return fail('Transición, vínculo o historial alterado');
  return {ok:true};
 }
 for(const o of old){
  const n=next.find(x=>x.id===o.id);
  if(same(o,n))continue;
  if(!o.ocStateV2)return fail('OC histórica requiere validación V-01–V-03');
  if(o.ocStateV2!=='borrador'||o.createdByV2!==user?.id||user.role!=='admin'||!validPrices(n))return fail('OC fuera de borrador no editable');
  for(const k of ['id','folio','createdByV2','ocStateV2','ocHistoryV2','signedDocumentV2','sustituye','sustituida_por'])if(!same(n[k],o[k]))return fail('Metadato inmutable: '+k);
 }
 for(const n of next.filter(n=>!old.some(o=>o.id===n.id))){
  if(user?.role!=='admin'||n.ocStateV2!=='borrador'||n.createdByV2!==user.id||!validPrices(n)||!Array.isArray(n.ocHistoryV2)||n.ocHistoryV2.length||n.signedDocumentV2||n.sustituye||n.sustituida_por)return fail('Nueva OC requiere borrador, creador e IVA explícito');
 }
 return {ok:true};
}
// Don't expose new monetary fields or signed OC documents to operational users.
export function sanitizeOCV2ForRole(project,user){
 if(!project||user?.role==='admin')return project;
 return {...project,ordenesCompra:(project.ordenesCompra||[]).map(o=>{
  if(!o.ocStateV2)return o;
  const {signedDocumentV2,ocHistoryV2,...rest}=o;
  const partidas=(o.partidas||[]).map(({precioUnit,subtotal,iva,total,breakdown,...p})=>p);
  return {...rest,partidas,ocHistoryV2:(ocHistoryV2||[]).map(({signedDocument,reason,...event})=>event)};
 })};
}
export function ocSignerCapabilityV2(id,ids){return !!id&&String(ids||'').split(',').map(s=>s.trim()).filter(Boolean).includes(id);}

// One read-only projection across Home, Work, Inbox and Firmas.
export function ocSigningRowsV2(projects=[]){
 return projects.flatMap(project=>(project.ordenesCompra||[]).filter(oc=>oc.ocStateV2==='firma').map(oc=>({project,oc})));
}
export function linkedOCV2(projects,item){
 const project=projects.find(p=>p.id===item.project_id);
 return project?.ordenesCompra?.find(o=>o.ocStateV2&&(item.data?.ocId===o.id||(!item.data?.ocId&&item.data?.documentoFolio===o.folio)));
}
export function ocReviewRowsV2(projects=[]){
 return projects.flatMap(p=>(p.ordenesCompra||[]).flatMap(o=>(o.partidas||[]).length?(o.partidas||[]).map((part,i)=>({project:p.name||p.id,projectId:p.id,folio:o.folio||o.id,ocId:o.id,provider:o.proveedor||'Sin proveedor registrado',model:part.vehiculo||part.descripcion||[part.marca,part.modelo].filter(Boolean).join(' ')||'Sin descripción',price:part.precioUnit??null,qty:part.cantidad??null,oldState:o.estadoOperativo||null,state:o.ocStateV2||null,basis:part.ivaBasis||null,replacement:o.sustituida_por||null,line:i})): [{project:p.name||p.id,projectId:p.id,folio:o.folio||o.id,ocId:o.id,provider:o.proveedor||'Sin proveedor registrado',model:'Sin partidas registradas',price:null,qty:null,oldState:o.estadoOperativo||null,state:o.ocStateV2||null,basis:null,replacement:o.sustituida_por||null,line:0}])).sort((a,b)=>a.project.localeCompare(b.project)||a.provider.localeCompare(b.provider)||a.model.localeCompare(b.model)||(a.price??-1)-(b.price??-1)||String(a.folio).localeCompare(String(b.folio)));
}
export function ocComparisonV2(project={}){
 const orders=project.ordenesCompra||[],pending=orders.some(o=>!o.ocStateV2||!ocAmountsV2(o).known);
 const committed=orders.filter(o=>['confirmada','en_expediente'].includes(o.ocStateV2));
 const total=pending?null:money(committed.reduce((s,o)=>s+cents(ocAmountsV2(o).total),0));
 const amount=project.montoEstimado==null||project.montoEstimado===''||!Number.isFinite(Number(project.montoEstimado))?null:Number(project.montoEstimado);
 return {amount,total,difference:amount===null||total===null?null:money(cents(amount)-cents(total)),pending};
}

export function editOCDraftV2(project,ocId,user,lines,provider){
 const order=(project.ordenesCompra||[]).find(o=>o.id===ocId);
 if(!order||order.ocStateV2!=='borrador'||order.createdByV2!==user?.id||user.role!=='admin')throw Error('Solo el creador puede editar un borrador');
 if(!Array.isArray(lines)||!lines.length)throw Error('Captura al menos una partida');
 const partidas=lines.map(l=>{const b=ocPriceV2(l.precioUnit,l.cantidad,l.ivaBasis,l.ivaRate??.16);if(!b)throw Error('Precio, cantidad e IVA obligatorios');return {...l,...b};});
 return {...project,ordenesCompra:project.ordenesCompra.map(o=>o.id===ocId?{...o,partidas,proveedor:String(provider||'').trim()||o.proveedor}:o)};
}
