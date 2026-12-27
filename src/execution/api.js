import {useState,useEffect} from '../lib/core.js';
import {IS_DEMO} from '../lib/runtime.js';
export const enabled=IS_DEMO&&typeof document!=='undefined'&&!!document.querySelector('meta[name="lp-execution"][content="isolated"]');
let session;
async function post(url,body,token){
 const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-lp-lab':'2',...(token?{'x-lp-session':token}:{})},
  body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const data=await r.json();
 if(!r.ok)throw Object.assign(Error(data.error||'No fue posible actualizar los datos.'),{status:r.status});
 return data;
}
export async function request(profile,body){
 if(!enabled)throw Error('Entorno no habilitado.');
 if(session?.profile!==profile)session={profile,promise:post('/execution/session',{profile})};
 try{
  const {token}=await session.promise;
  return await post('/execution',body,token);
 }catch(e){
  if(e.status===401||!e.status)session=null;
  if(e.status)throw e;
  throw Error('Conexión interrumpida. Actualiza y verifica la bitácora antes de repetir una operación.');
 }
}
export function useBook(profile,society){
 const [data,setData]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const reload=()=>setAttempt(n=>n+1);
 useEffect(()=>{
  let live=true;
  setError('');setData(null);
  request(profile,{action:'read',society}).then(d=>{if(live)setData(d);}).catch(e=>{if(live)setError(e.message);});
  return ()=>{live=false;};
 },[profile,society,attempt]);
 return {data:data?.actor.subject===profile&&data?.actor.society===society?data:null,error,reload,setData};
}
export async function download(profile,society,file){
 const d=await request(profile,{action:'download',society,id:file.id});
 const bytes=Uint8Array.from(atob(d.pdf),c=>c.charCodeAt(0));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==file.sha)throw Error('La huella digital del PDF cambió.');
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
 a.download='Original-'+file.id+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
}
export const file64=file=>new Promise((resolve,reject)=>{
 if(file?.size>2097152)return reject(Error('El PDF debe pesar como máximo 2 MB.'));
 const r=new FileReader();
 r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=()=>reject(Error('No se pudo leer el PDF.'));
 r.readAsDataURL(file);
});
