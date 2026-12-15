// LP-2027-DEV-007 — contrato productivo INACTIVO.
export const LP2027_DOCS_PERSISTENCE=false;
export function assertDocsPersistenceOff2027(){
 if(LP2027_DOCS_PERSISTENCE!==false) throw new Error('Persistencia documental LP2027 no autorizada');
 return true;
}
export function documents2027HandlerDisabled(){
 assertDocsPersistenceOff2027();
 return {ok:false,status:503,error:'LP2027_DOCS_PERSISTENCE=false — integración productiva no autorizada'};
}
