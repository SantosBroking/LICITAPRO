// B2: registro de cambios compartido por los adaptadores del demo.
const SECRET=/^(?:authorization|password|secret|token|api[_-]?key|resend[_-]?key|service[_-]?role[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key|llaveCorreo|claveCorreo|resendApiKey|smtpPassword)$/i;
const sensitive=k=>SECRET.test(k)||/(?:api.?key|secret|password|credential|llave.?correo|clave.?correo)/i.test(k);
const redact=(v,k='')=>{
  if(v===undefined)return null;
  if(sensitive(k))return '[credencial omitida]';
  if(typeof v==='string'){
    if(/^data:.*;base64,/is.test(v))return '[contenido de archivo omitido]';
    if(/^(?:re_[A-Za-z0-9_-]{12,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(v))return '[credencial omitida]';
    if(/^https?:\/\//.test(v)){try{const u=new URL(v);if([...u.searchParams.keys()].some(x=>/token|signature|key|credential/i.test(x))){u.search='';return u.toString()+' [firma omitida]';}}catch{}}
    return v;
  }
  if(Array.isArray(v))return v.map(x=>redact(x,k));
  if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(key=>[key,redact(v[key],key)]));
  return v;
};
const canonical=v=>v===undefined?'__absent__':JSON.stringify(v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):Array.isArray(v)?v.map(canonical):v);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const metaFields=new Set(['updated_at','created_at','seen_by_admin_at','seen_by_creator_at']);
function diff(before,after,path=[],out=[]){
  if(canonical(before)===canonical(after))return out;
  const key=path.at(-1)||'';
  if(plain(before)&&plain(after)&&!sensitive(key)){
    for(const k of new Set([...Object.keys(before),...Object.keys(after)])){
      if(path.length===0&&metaFields.has(k))continue;
      diff(before[k],after[k],[...path,k],out);
    }
  }else{
    // Arrays de entidades identificables: no copiar todo el histórico al editar un elemento.
    const identifiable=a=>Array.isArray(a)&&a.every(x=>plain(x)&&x.id!=null)&&new Set(a.map(x=>String(x.id))).size===a.length;
    if(identifiable(before)&&identifiable(after)&&!sensitive(key)){
      const a=new Map(before.map(x=>[String(x.id),x])),b=new Map(after.map(x=>[String(x.id),x]));
      const initialLength=out.length;
      for(const id of new Set([...a.keys(),...b.keys()]))diff(a.get(id),b.get(id),[...path,'['+id+']'],out);
      if(out.length===initialLength&&canonical(before)!==canonical(after))out.push({field:path.join('.')||'registro',before:redact(before,key),after:redact(after,key)});
    }else out.push({field:path.join('.')||'registro',before:redact(before,key),after:redact(after,key),beforePresent:before!==undefined,afterPresent:after!==undefined});
  }
  return out;
}
const identity=(row,table)=>String(table==='quote_versions'&&row.quoteUid?row.quoteUid+':'+row.number:row.id??row.project_id??row.user_id??'');
const tables=s=>({...s?.tables,inventory_movements:s?.meta?.pkg02InventoryPreview?.movements||[],inventory_reservations:s?.meta?.pkg02InventoryPreview?.reservations||[],storage_objects:s?.meta?.auditStorageObjects||[]});
const body=row=>{
  if(!row)return undefined;
  const copy={...row};for(const k of metaFields)delete copy[k];return copy;
};
const readableReason=(previous,row,ctx)=>{
  const a=previous?.data||previous||{},d=row?.data||row||{};
  const changed=['archivedReason','reason','motivo','commentary','comentario'].find(k=>d[k]!==a[k]&&typeof d[k]==='string'&&d[k].trim());
  const history=canonical(d.statusHistory)!==canonical(a.statusHistory)?d.statusHistory?.at(-1):null;
  const changedOC=(d.ordenesCompra||[]).find(o=>{const prev=(a.ordenesCompra||[]).find(x=>x.id===o.id);return (o.ocHistoryV2||[]).length>(prev?.ocHistoryV2||[]).length;});
  const explicit=ctx.reason||(changed?d[changed]:null)||history?.motivo||history?.reason||changedOC?.ocHistoryV2?.at(-1)?.reason;
  return typeof explicit==='string'&&explicit.trim()?redact(explicit.trim()):'Motivo no capturado; cambio confirmado';
};
let seq=0;
export function buildAuditEntries(before,after,actor,context={}){
  const old=tables(before),next=tables(after),events=[],at=context.at||new Date().toISOString();
  for(const table of new Set([...Object.keys(old),...Object.keys(next)])){
    if(table==='audit_log'||!Array.isArray(old[table]||[])||!Array.isArray(next[table]||[]))continue;
    const a=new Map((old[table]||[]).map(x=>[identity(x,table),x])),b=new Map((next[table]||[]).map(x=>[identity(x,table),x]));
    for(const id of new Set([...a.keys(),...b.keys()])){
      const x=a.get(id),y=b.get(id),changes=diff(body(x),body(y));
      if(!changes.length)continue;
      const action=!x?'creación':!y?'retiro':(x.data?.archived!==true&&y.data?.archived===true)?'archivo':(x.data?.archived===true&&y.data?.archived!==true)?'restauración':'actualización';
      const eventId=globalThis.crypto?.randomUUID?.()||'audit-'+Date.now()+'-'+(++seq);
      const reason=readableReason(x,y,context);
      events.push({id:eventId,timestamp:at,userId:actor?.id||'sistema-demo',userName:actor?.name||actor?.email||'Sistema demo',action,entity:table,entityId:id,reason,details:changes.map(c=>c.field).join(', '),changes,source:context.source||'demo',es_prueba:false});
    }
  }
  return events;
}
export function visibleAuditEntries(rows,actor){
  if(actor?.role!=='admin'||actor.active===false)return [];
  const finance=actor.permissions?.economics_read??actor.economics_read;
  const write=actor.permissions?.economics_write??actor.economics_write;
  const full=(finance??(write??true))===true||write===true;
  return rows.map(row=>{
    const entry=row.data||row;
    if(full)return redact(entry);
    return {id:entry.id,timestamp:entry.timestamp,userId:entry.userId,userName:entry.userName,action:entry.action,entity:entry.entity,entityId:entry.entityId,es_prueba:entry.es_prueba,details:'Valores reservados por permiso financiero',reason:'Reservado',changes:[]};
  }).sort((a,b)=>String(b.timestamp||'').localeCompare(String(a.timestamp||'')));
}
