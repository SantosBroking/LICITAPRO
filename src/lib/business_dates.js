// LP-V2 B1: fechas civiles del negocio, no diferencias de timestamps.
export const BUSINESS_ZONE='America/Mexico_City';
const DAY=86400000;
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:BUSINESS_ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
const validCivil=s=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const d=new Date(s+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
};
export function businessDate(value=new Date()){
  if(value===null||value==='')return null;
  if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return validCivil(value)?value:null;
  const d=new Date(value);
  if(!Number.isFinite(d.getTime()))return null;
  const p=Object.fromEntries(dateFormatter.formatToParts(d).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
}
export function businessDaysUntil(value,now=new Date()){
  if(value===undefined||value===null||value==='')return null;
  const a=businessDate(value),b=businessDate(now);
  if(!a||!b)return null;
  return (Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY;
}
export function formatBusinessDate(value){
  if(value===undefined||value===null||value==='')return '';
  const d=businessDate(value);
  if(!d)return '';
  const [y,m,day]=d.split('-');
  return Number(day)+' '+['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][Number(m)-1]+' '+y;
}
