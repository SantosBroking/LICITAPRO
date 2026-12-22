// B3 — shared mutation guard. No real-user identifiers or assignments.
export function economicsRankV2(p={}) {
  if(p.role!=='admin') return 0;
  const write=typeof p.economics_write==='boolean'?p.economics_write:true;
  const read=typeof p.economics_read==='boolean'?p.economics_read:write;
  return write?2:read?1:0;
}
export function validateUserMutationV2({actorId,target,changes={},profiles=null}={}) {
  if(!actorId||!target?.id) return {ok:false,error:'Identidad no verificada'};
  const next={...target};
  for(const key of ['active','role','economics_read','economics_write']) if(changes[key]!==undefined) next[key]=changes[key];
  if(actorId===target.id && (
    economicsRankV2(next)>economicsRankV2(target) ||
    (target.role!=='admin'&&next.role==='admin') ||
    (target.active===false&&next.active!==false)
  )) return {ok:false,error:'No puedes elevar tus propios permisos.'};
  if(target.role!=='admin'&&next.role==='admin' &&
     (typeof changes.economics_read!=='boolean'||typeof changes.economics_write!=='boolean'))
    return {ok:false,error:'Al promover a Admin, selecciona explícitamente lectura y escritura de Economía.'};
  if(Array.isArray(profiles)&&target.role==='admin'&&target.active!==false&&
     (next.role!=='admin'||next.active===false)&&
     !profiles.some(p=>p.id!==target.id&&p.role==='admin'&&p.active!==false))
    return {ok:false,error:'No se puede desactivar ni quitar el rol admin al último administrador activo.'};
  return {ok:true,next};
}
