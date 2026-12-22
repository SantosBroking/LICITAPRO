import {sanitizeOCV2ForRole} from './oc_v2.js';
import {getPermissions} from './permissions.js';
// B3: capture is separated from legacy quote calculation. Never mutate stored data.
export function projectEconomicsResponseV2(project,user){
 project=sanitizeOCV2ForRole(project,user);
 if(getPermissions(user).verEconomia)return project;
 const clean=value=>{
  if(Array.isArray(value))return value.map(clean);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([k])=>k!=='finance2027').map(([k,v])=>[k,clean(v)]));
  return value;
 };
 return clean(project);
}
export function economicsUserV2(profile){
 const permissions={...(profile?.permissions||{})};
 for(const k of ['economics_read','economics_write'])if(typeof profile?.[k]==='boolean')permissions[k]=profile[k];
 return {...profile,permissions};
}
