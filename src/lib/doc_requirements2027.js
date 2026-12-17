// LP-2027-DEV-007 — requisitos documentales e historial append-only en Preview.
export const DOC_REQUIREMENT_STATES_2027=Object.freeze(['requerido','localizado','pendiente_revision','validado','vencido','faltante','no_aplicable']);
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const admin=u=>u?.role==='admin';
const now=()=>new Date().toISOString();

export function validateRequirement2027(req={}){
 if(!DOC_REQUIREMENT_STATES_2027.includes(req.estado)) throw new Error('Estado documental inválido');
 if(req.estado==='validado'&&(!req.validatedBy||!req.validatedAt)) throw new Error('validado exige responsable y fecha');
 if(req.estado==='vencido'&&!req.vigencia_hasta) throw new Error('vencido exige vigencia verificable');
 if(req.estado==='no_aplicable'&&(!req.reason||!req.changedBy)) throw new Error('no_aplicable exige motivo y usuario');
 return true;
}

export function createDemoRequirementStore2027(seed=[]){
 let rows=clone(seed);
 const append=(entry)=>{validateRequirement2027(entry);rows.push(clone(entry));return clone(entry);};
 return {
  list(){return clone(rows);},
  create(input,user){
   if(!admin(user))throw new Error('no autorizado');
   if(!['document_health','bases','corporate_dossier'].includes(input.origin))throw new Error('origen de requisito no autorizado');
   if(input.origin==='bases'&&!input.sourceRef)throw new Error('requisito desde bases exige referencia');
   const at=now();
   return append({id:input.id||'req-'+Date.now(),subjectType:input.subjectType||'project',subjectId:input.subjectId,
    sociedad:input.sociedad||null,origin:input.origin,sourceRef:input.sourceRef||null,description:input.description||'',
    etapa:input.etapa||'sin_etapa',responsable:input.responsable||null,estado:'requerido',vigencia_hasta:input.vigencia_hasta||null,
    documentRef:input.documentRef||null,changedBy:user.email||user.name||user.id||'admin',changedAt:at,reason:'',validatedBy:null,validatedAt:null,observation:''});
  },
  transition(id,estado,user,opts={}){
   if(!admin(user))throw new Error('no autorizado');
   const prev=[...rows].reverse().find(x=>x.id===id);
   if(!prev)throw new Error('requisito no encontrado');
   const at=now(),next={...prev,historyOf:prev.changedAt,estado,changedBy:user.email||user.name||user.id||'admin',changedAt:at,
     reason:opts.reason||'',observation:opts.observation||'',documentRef:opts.documentRef??prev.documentRef,
     vigencia_hasta:opts.vigencia_hasta??prev.vigencia_hasta};
   if(estado==='validado'){next.validatedBy=next.changedBy;next.validatedAt=at;}
   if(estado==='no_aplicable'&&!next.reason)throw new Error('no_aplicable exige motivo y usuario');
   if(estado==='vencido'&&!next.vigencia_hasta)throw new Error('vencido exige vigencia verificable');
   return append(next);
  }
 };
}
