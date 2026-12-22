// LP-V2/B0: los previews nunca usan autenticación ni datos reales.
// La única URL productiva conserva su comportamiento. No redirigir previews.
export const DEMO_CANONICAL_HOST='licitapro-git-lp2027-dev-001-broking1.vercel.app';

export function resolveRuntime(hostname) {
  return hostname === 'licitapro-beta.vercel.app' ? 'production' : 'demo';
}

// Conservado por compatibilidad; no hay redirección a otros despliegues.
export function canonicalDemoRedirectUrl(){ return null; }

const hostname = typeof window !== 'undefined' && window.location
  ? (window.location.hostname || '')
  : '';

export const RUNTIME = resolveRuntime(hostname);
export const IS_PRODUCTION = RUNTIME === 'production';
export const IS_DEMO = RUNTIME === 'demo';
// Compatibilidad con módulos existentes: esta ruta no se activa en V2.
export const IS_PREVIEW_EXISTING = false;
