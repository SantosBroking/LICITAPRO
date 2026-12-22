// Private reminder rows never enter companies, workspace payload or shared audit.
export function reminderPatchV2(p={}){
 const text=typeof p.text==='string'?p.text.trim():'';
 if(!text||text.length>500)throw Error('Escribe un recordatorio de hasta 500 caracteres');
 const dueDate=p.dueDate||null;
 if(dueDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)||!Number.isFinite(Date.parse(dueDate))||new Date(dueDate).toISOString().slice(0,10)!==dueDate))throw Error('Fecha inválida');
 return {text,dueDate,done:p.done===true};
}
export function updateReminderV2(rows,actor,p,at=new Date().toISOString(),newId){
 if(!actor?.id||actor.active===false)throw Error('Sesión no válida');
 const mine=rows.filter(r=>r.owner_id===actor.id);
 if(p.action==='list')return {rows,reminders:mine};
 if(p.action==='create'){
  if(typeof p.companyId!=='string'||!p.companyId)throw Error('Selecciona una empresa');
  const data=reminderPatchV2(p),row={id:newId,owner_id:actor.id,company_id:p.companyId,data,updated_at:at,history:[{at,actorId:actor.id,before:null,after:data}]};
  return {rows:[...rows,row],reminders:[...mine,row],row};
 }
 if(p.action!=='update')throw Error('Acción no válida');
 const old=mine.find(r=>r.id===p.id);
 if(!old)throw Error('Recordatorio no encontrado');
 if(old.updated_at!==p.expectedUpdatedAt)throw Error('Recordatorio modificado; recarga');
 const data=reminderPatchV2(p),row={...old,data,updated_at:at,history:[...(old.history||[]),{at,actorId:actor.id,before:old.data,after:data}]};
 return {rows:rows.map(r=>r.id===row.id?row:r),reminders:mine.map(r=>r.id===row.id?row:r),row};
}
