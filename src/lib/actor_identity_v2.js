// A presentation-only alias table. No inference or data migration.
const key=v=>String(v||'').trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/\s+/g,' ');
export function actorLabelV2(recorded,profiles=[]){
 if(!recorded)return '—';
 const matches=profiles.filter(p=>(p.historyAliases||[]).some(a=>key(a)===key(recorded)));
 if(matches.length!==1||!matches[0].name)return recorded;
 const name=matches[0].name;
 return key(name)===key(recorded)?recorded:name+' (registrado como '+recorded+')';
}
// Demo only: no real name/email mappings until V10 validates them.
export const DEMO_HISTORY_ALIASES_V2=Object.freeze([{name:'Luis Eduardo (Admin)',historyAliases:['Eduardo Contreras demo','Luis Eduardo demo']}]);
