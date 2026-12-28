import { run, check } from './service.mjs'
// Dormant port for a private Node host. Never load the lab's profile selector here.
export function withIdentity({ pool, verify, stage }) {
  return async function handle(token, cmd) {
    check(
      stage === 'isolated' &&
        process.env.NODE_ENV !== 'production' &&
        process.env.VERCEL_ENV !== 'production',
      'Conector inactivo.',
      503,
    )
    check(token && typeof token === 'string' && !cmd.useSample, 'Identidad o documento no válido.', 401)
    const person = await verify(token)
    check(
      person?.active && person.subject && person.organizations?.includes(cmd.org),
      'Sesión sin acceso.',
      403,
    )
    return run(pool, person.subject, cmd)
  }
}
