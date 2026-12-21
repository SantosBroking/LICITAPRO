// LP-2027-DEV-001 — runtime fail-closed.
export const DEMO_CANONICAL_HOST='licitapro-git-lp2027-dev-001-broking1.vercel.app';

export function resolveRuntime(hostname) {
  if (hostname === 'licitapro-beta.vercel.app') return 'production';
  if (hostname === DEMO_CANONICAL_HOST) return 'preview-existing';
  return 'demo';
}

export function canonicalDemoRedirectUrl({hostname='',pathname='/',search='',hash=''}={}){
  if(resolveRuntime(hostname)!=='demo') return null;
  if(hostname===DEMO_CANONICAL_HOST) return null;
  // Solo previews únicos del proyecto LicitaPro en la cuenta broking1.
  // No afecta localhost ni otros dominios/branches nombrados.
  if(!/^licitapro-[a-z0-9]+-broking1\.vercel\.app$/i.test(hostname)) return null;
  return 'https://'+DEMO_CANONICAL_HOST+(pathname||'/')+(search||'')+(hash||'');
}

const hostname = typeof window !== 'undefined' && window.location
  ? (window.location.hostname || '')
  : '';

export const RUNTIME = resolveRuntime(hostname);
export const IS_PRODUCTION = RUNTIME === 'production';
export const IS_DEMO = RUNTIME === 'demo';
export const IS_PREVIEW_EXISTING = RUNTIME === 'preview-existing';

if(typeof window!=='undefined'&&window.location){
  const target=canonicalDemoRedirectUrl(window.location);
  if(target) window.location.replace(target);
}
