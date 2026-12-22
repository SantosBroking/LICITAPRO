// LP-2027-REL-01 / D-3 — archivo lógico reversible para proyectos y vehículos.
const clone=x=>structuredClone(x);

export function isArchived2027(record){
  return record?.archived===true;
}
export function activeRecords2027(records=[]){
  return (Array.isArray(records)?records:[]).filter(x=>!isArchived2027(x));
}
export function archivedRecords2027(records=[]){
  return (Array.isArray(records)?records:[]).filter(isArchived2027);
}
export function archiveRecord2027(record,user={},reason='',at=new Date().toISOString()){
  if(!record?.id) throw new Error('Registro inválido para archivar');
  if(user?.role!=='admin') throw new Error('Solo un admin puede archivar');
  const next=clone(record);
  next.archived=true;
  next.archivedAt=at;
  next.archivedBy=user.email||user.name||user.id||'admin';
  if(String(reason||'').trim()) next.archivedReason=String(reason).trim();
  else delete next.archivedReason;
  return next;
}
export function restoreRecord2027(record,user={}){
  if(!record?.id) throw new Error('Registro inválido para restaurar');
  if(user?.role!=='admin') throw new Error('Solo un admin puede restaurar');
  const next=clone(record);
  delete next.archived;
  delete next.archivedAt;
  delete next.archivedBy;
  delete next.archivedReason;
  return next;
}
