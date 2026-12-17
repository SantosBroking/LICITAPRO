// Espejo testeable del predicado duplicado en api/*.js.
// Los endpoints no importan este archivo para no crear una función Vercel adicional.
export function shouldDisableServer(vercelEnv) {
  return vercelEnv !== 'production';
}
