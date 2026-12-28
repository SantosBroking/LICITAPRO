import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { local, pool } from './local.mjs'
import { run, check, Denied, needsFile } from './service.mjs'
import { testPDF, members } from './setup.mjs'
import { names } from '../src/domain.js'
local()
const test = process.argv.includes('--test')
const db = pool('fleet_app', test ? 'fleet_test' : 'fleet_lab')
const sessions = new Map()
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
}
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://local').pathname
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'",
  )
  const json = (status, x) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(x))
  }
  try {
    if (path === '/lab') {
      check(
        req.method === 'POST' &&
          req.headers['content-type'] === 'application/json' &&
          req.headers['x-fleet'] === 'private' &&
          (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'),
        'Solo laboratorio privado.',
        403,
      )
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        check(raw.length < 3000000, 'El archivo supera 2 MB.', 413)
      }
      const cmd = JSON.parse(raw)
      if (cmd.action === 'session') {
        const profile = members.find((m) => m[0] === cmd.profile)
        check(profile, 'Perfil de prueba no disponible.', 401)
        const token = randomUUID()
        for (const [k, v] of sessions) if (v.until < Date.now()) sessions.delete(k)
        if (sessions.size > 256) sessions.delete(sessions.keys().next().value)
        sessions.set(token, { who: profile[0], until: Date.now() + 3600000 })
        return json(200, { token, profiles: members })
      }
      const session = sessions.get(req.headers['x-session'])
      check(session?.until > Date.now(), 'Sesión de prueba vencida. Recarga para continuar.', 401)
      if (cmd.useSample && needsFile.includes(cmd.action)) {
        // Deterministic retry of an already generated sample.
        if (!session.samples) session.samples = new Map()
        if (!session.samples.has(cmd.id)) session.samples.set(cmd.id, await testPDF(names[cmd.action]))
        if (session.samples.size > 100) session.samples.delete(session.samples.keys().next().value)
        cmd.pdf = session.samples.get(cmd.id)
      }
      return json(200, await run(db, session.who, cmd))
    }
    if (!['GET', 'HEAD'].includes(req.method)) return json(405, {})
    const file = path === '/' || path === '/nuevo' ? '/index.html' : path
    if (!/^\/(index\.html|mark\.svg|assets\/[\w.-]+\.(js|css|woff2|svg))$/.test(file)) return json(404, {})
    const data = await readFile('dist' + file)
    res.writeHead(200, { 'content-type': types[file.split('.').pop()] })
    res.end(data)
  } catch (e) {
    if (e instanceof Denied) return json(e.status, { error: e.message })
    if (e instanceof SyntaxError) return json(400, { error: 'Solicitud inválida.' })
    if (e.code === 'ENOENT') return json(404, {})
    console.error(e.code || e.name)
    json(503, { error: 'No se pudo confirmar el movimiento. Consulta Actividad antes de volver a intentar.' })
  }
}).listen(test ? 3021 : 3000, test ? '127.0.0.1' : '0.0.0.0', () =>
  console.log('LicitaPro · laboratorio privado', test ? 3021 : 3000),
)
