// LP-2027-DEV-003D — adaptador productivo DF-001; inactivo por bandera.
import { getPermissions } from './permissions.js';
import { LP2027_COMMERCIAL_PERSISTENCE,LP2027_COMMERCIAL_UNAVAILABLE } from './commercial_persistence2027.js';

export function createAuthorizationSupabase2027({request,enabled=LP2027_COMMERCIAL_PERSISTENCE}={}){
  if(typeof request!=='function')throw new Error('request requerido');
  return {
    async action(user,action,payload={}){
      if(!getPermissions(user).isAdmin)return {ok:false,error:'no autorizado'};
      if(!enabled)return {ok:false,error:LP2027_COMMERCIAL_UNAVAILABLE};
      return request('/api/inbox-update',{authorization:{action,...payload}});
    }
  };
}
