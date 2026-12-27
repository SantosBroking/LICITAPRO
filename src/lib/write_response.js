// Apply the same visibility rules to persisted values as to the initial load.
// Never write this projection back over the authoritative record.
import {sanitizeProjectForRole,sanitizeVehicleForRole,sanitizeCompanyForRole,
 sanitizeConfigForRole,removeSensitiveKeysDeep} from './data_sanitize.js';
import {projectEconomicsResponseV2} from './economics_access_v2.js';

export function writeResponse(entity,record,user){
 const admin=user?.role==='admin';
 switch(entity){
  case 'project': {
   const {__serverUpdatedAt,...data}=record;
   const safe=admin?data:removeSensitiveKeysDeep(sanitizeProjectForRole(data,user),user);
   return {...projectEconomicsResponseV2(safe,user),...(__serverUpdatedAt?{__serverUpdatedAt}:{})};
  }
  case 'vehicle':return admin?record:removeSensitiveKeysDeep(sanitizeVehicleForRole(record,user),user);
  case 'company':return sanitizeCompanyForRole(record,user);
  case 'config': {
   const data={...record};
   if(data.notif){data.notif={...data.notif};delete data.notif.resendKey;}
   return sanitizeConfigForRole(data,user);
  }
  default:throw Error('Tipo de registro desconocido');
 }
}
