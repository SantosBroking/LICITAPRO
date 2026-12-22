import {STATUSES} from './constants.js';
import {businessDate} from './business_dates.js';
export const HISTORY_STATES=['cerrado','perdida','cancelada'];
const won=['ganada','contrato','entrega','facturado','cobrado'];
const admin=u=>u?.role==='admin'&&u.active!==false;
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const statusLabelV2=id=>STATUSES.find(s=>s.id===id)?.label||id||'Sin estado';
export function availableProjectStatusesV2(p,u,c={}){
 if(!u?.id||u.active===false||p.status==='cerrado'||(['perdida','cancelada'].includes(p.status)&&!admin(u)))return STATUSES.filter(s=>s.id===p.status);
 return STATUSES.filter(s=>s.id===p.status||s.id!=='cerrado'||(admin(u)&&won.includes(p.status)&&c.operation===true&&c.finance===true));
}
export function transitionProjectV2(p,to,u,{reason='',confirmed=false,operation=false,finance=false,at=new Date().toISOString()}={}){
 if(!p||!u?.id||u.active===false)throw Error('Usuario no válido');
 if(p.status===to)return p;
 if(!confirmed)throw Error('Confirma estado anterior y nuevo');
 if(!availableProjectStatusesV2(p,u,{operation,finance}).some(s=>s.id===to))throw Error('Transición no autorizada');
 if((['perdida','cancelada'].includes(to)||['perdida','cancelada'].includes(p.status))&&!String(reason).trim())throw Error('Motivo obligatorio');
 if(!Number.isFinite(Date.parse(at)))throw Error('Fecha inválida');
 const e={de:p.status??null,a:to,por:u.name||u.email||u.id,actorId:u.id,fecha:at,motivo:String(reason).trim()||'Cambio confirmado',confirmed:true};
 if(to==='cerrado')e.closure={operation:{confirmed:true,actorId:u.id,at},finance:{confirmed:true,actorId:u.id,at}};
 return {...p,status:to,statusHistory:[...(p.statusHistory||[]),e]};
}
export function validateProjectStatusSaveV2(before,after,u){
 if(!before)return (after.statusHistory||[]).length||after.status!==undefined&&after.status!=='prospecto'?{ok:false,error:'El proyecto nuevo inicia en Prospecto'}:{ok:true};
 const old=before.statusHistory||[],next=after.statusHistory||[];
 if(before.status===after.status)return stable(old)===stable(next)?{ok:true}:{ok:false,error:'El historial es inmutable'};
 const e=next.at(-1);
 try{
  const n=transitionProjectV2(before,after.status,u,{reason:e?.motivo,confirmed:e?.confirmed===true,operation:e?.closure?.operation?.confirmed===true,finance:e?.closure?.finance?.confirmed===true,at:e?.fecha});
  return e?.fecha&&stable(n.statusHistory)===stable(next)?{ok:true}:{ok:false,error:'Historial o confirmación inválido'};
 }catch(err){return {ok:false,error:err.message};}
}
export function validateProjectFormV2(p){
 const errors={};
 if(!String(p.name||'').trim())errors.name='Captura el nombre del proyecto';
 if(!String(p.tipoOperacion||'').trim())errors.tipoOperacion='Selecciona el tipo de operación';
 if(p.montoEstimado!=null&&p.montoEstimado!==''&&(!Number.isFinite(Number(p.montoEstimado))||Number(p.montoEstimado)<0))errors.montoEstimado='Monto no negativo; cero significa pendiente de estimar';
 let last=null;
 for(const k of ['fechaPublicacion','fechaAclaraciones','fechaPropuesta','fechaFallo','fechaContrato']){
  if(!p[k])continue;const d=businessDate(p[k]);
  if(!d||d!==p[k]){errors[k]='Fecha inválida';continue;}
  if(last&&d<last.date)errors[k]='No puede ser anterior a '+last.label;
  last={date:d,label:({fechaPublicacion:'publicación',fechaAclaraciones:'aclaraciones',fechaPropuesta:'propuesta',fechaFallo:'fallo',fechaContrato:'contrato'})[k]};
 }
 return errors;
}

// Copy only evidence after the frozen sanitizer. The endpoint validates it against authenticated actor and persisted history.
export function copyStatusEvidenceV2(safe,incoming){
 return Object.prototype.hasOwnProperty.call(incoming||{},'statusHistory')?{...safe,statusHistory:incoming.statusHistory}:safe;
}
