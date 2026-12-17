// LP-2027-DEV-001 — bloqueo explícito de red en runtime demo.
import { handleDemoApiRequest } from './api.js';

const EXTERNAL_ALLOWLIST=new Set(['esm.sh','cdn.jsdelivr.net']);
const BLOCKED_EXPLICIT=new Set(['api.resend.com','api.anthropic.com','googleapis.com']);

export function classifyDemoRequest(input,origin){
  const base=origin || (typeof window!=='undefined'?window.location.origin:'https://demo.local');
  let url;
  try { url=new URL(typeof input==='string'?input:input.url,base); }
  catch(e){ return 'block'; }
  if(url.protocol==='data:' || url.protocol==='blob:') return 'allow';
  if(url.origin===new URL(base).origin) return url.pathname.startsWith('/api/')?'demo-api':'allow';
  if(url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.googleapis.com') || BLOCKED_EXPLICIT.has(url.hostname)) return 'block';
  if(EXTERNAL_ALLOWLIST.has(url.hostname)) return 'allow';
  return 'block';
}

export function installDemoNetworkGuard(){
  if(typeof window==='undefined' || window.__lpDemoNetworkGuardInstalled) return;
  window.__lpDemoNetworkGuardInstalled=true;

  const nativeFetch=window.fetch.bind(window);
  window.fetch=async function guardedFetch(input,init){
    const kind=classifyDemoRequest(input,window.location.origin);
    if(kind==='demo-api') return handleDemoApiRequest(input,init||{});
    if(kind==='allow') return nativeFetch(input,init);
    const raw=typeof input==='string'?input:input?.url;
    throw new Error('[PREVIEW AISLADO] Red bloqueada: '+raw);
  };

  if(typeof window.XMLHttpRequest==='function'){
    const NativeXHR=window.XMLHttpRequest;
    window.XMLHttpRequest=class DemoGuardedXHR extends NativeXHR {
      open(method,url,...rest){
        const kind=classifyDemoRequest(url,window.location.origin);
        if(kind==='block') throw new Error('[PREVIEW AISLADO] XHR bloqueado: '+url);
        if(kind==='demo-api') throw new Error('[PREVIEW AISLADO] XHR /api no permitido; usa fetch simulado');
        return super.open(method,url,...rest);
      }
    };
  }
}
