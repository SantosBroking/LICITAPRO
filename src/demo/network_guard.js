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


export function classifyPreviewExistingRequest(input,origin){
  const base=origin || (typeof window!=='undefined'?window.location.origin:'https://preview.local');
  let url;
  try { url=new URL(typeof input==='string'?input:input.url,base); }
  catch(e){ return 'block'; }
  if(url.origin===new URL(base).origin && url.pathname.startsWith('/api/')) return 'demo-api';
  if(BLOCKED_EXPLICIT.has(url.hostname) || url.hostname.endsWith('.googleapis.com')) return 'block';
  return 'allow';
}

export function installPreviewExistingNetworkGuard(){
  if(typeof window==='undefined' || window.__lpPreviewExistingNetworkGuardInstalled) return;
  window.__lpPreviewExistingNetworkGuardInstalled=true;

  const nativeFetch=window.fetch.bind(window);
  window.fetch=async function previewExistingFetch(input,init){
    const base=window.location.origin;
    let url;
    try { url=new URL(typeof input==='string'?input:input.url,base); }
    catch(e){ throw new Error('[PREVIEW DATOS EXISTENTES] URL inválida'); }

    const kind=classifyPreviewExistingRequest(input,base);
    if(kind==='demo-api') return handleDemoApiRequest(input,init||{});
    if(kind==='block') throw new Error('[PREVIEW DATOS EXISTENTES] Servicio externo bloqueado: '+url.hostname);
    return nativeFetch(input,init);
  };

  if(typeof window.XMLHttpRequest==='function'){
    const NativeXHR=window.XMLHttpRequest;
    window.XMLHttpRequest=class PreviewExistingGuardedXHR extends NativeXHR {
      open(method,url,...rest){
        const parsed=new URL(url,window.location.origin);
        if(parsed.origin===window.location.origin && parsed.pathname.startsWith('/api/')) {
          throw new Error('[PREVIEW DATOS EXISTENTES] XHR /api bloqueado; usa fetch simulado');
        }
        if(BLOCKED_EXPLICIT.has(parsed.hostname) || parsed.hostname.endsWith('.googleapis.com')) {
          throw new Error('[PREVIEW DATOS EXISTENTES] Servicio externo bloqueado: '+parsed.hostname);
        }
        return super.open(method,url,...rest);
      }
    };
  }
}
