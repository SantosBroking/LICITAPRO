// LP-2027-DEV-001 — runtime fail-closed.
export function resolveRuntime(hostname) {
  return hostname === 'licitapro-beta.vercel.app' ? 'production' : 'demo';
}

const hostname = typeof window !== 'undefined' && window.location
  ? (window.location.hostname || '')
  : '';

export const RUNTIME = resolveRuntime(hostname);
export const IS_PRODUCTION = RUNTIME === 'production';
export const IS_DEMO = RUNTIME === 'demo';
