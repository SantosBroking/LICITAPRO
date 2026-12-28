import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import pg from 'pg'
pg.types.setTypeParser(1082, (v) => v)
pg.types.setTypeParser(20, Number)
const host = resolve('.lab')
const bin = (name) => (process.env.PG_BIN ? resolve(process.env.PG_BIN, name) : name)
const launch = (name, args) => {
  const p = spawnSync(bin(name), args, { encoding: 'utf8', timeout: 25000 })
  if (p.status !== 0) throw Error(p.error?.message || p.stderr || p.stdout)
}
export function local(setup = false) {
  if (
    process.env.VERCEL ||
    process.env.NODE_ENV === 'production' ||
    process.env.CF_PAGES ||
    process.env.DATABASE_URL
  )
    throw Error('Solo desarrollo privado sin conexión externa')
  const dir = host + '/db'
  if (setup) {
    mkdirSync(host, { mode: 0o700, recursive: true })
    if (!existsSync(dir + '/PG_VERSION'))
      launch('initdb', [
        '-D',
        dir,
        '--no-locale',
        '-E',
        'UTF8',
        '-U',
        'postgres',
        '--auth-local=trust',
        '--auth-host=reject',
      ])
  }
  if (!existsSync(dir + '/PG_VERSION')) throw Error('Falta npm run setup')
  // A preview and a local command can have different PID namespaces.
  // Check the private socket first so both processes share a single server.
  const status = spawnSync(bin('pg_isready'), [
    '-q',
    '-h',
    host,
    '-p',
    '55436',
    '-U',
    'postgres',
    '-d',
    'postgres',
  ]).status
  if (status === 0) return
  if (status === 1) throw Error('PostgreSQL está iniciando o en mantenimiento.')
  if (status !== 2) throw Error('No se pudo comprobar el servidor local con pg_isready.')
  if (spawnSync(bin('pg_ctl'), ['-D', dir, 'status']).status !== 0)
    launch('pg_ctl', [
      '-D',
      dir,
      '-l',
      host + '/postgres.log',
      '-o',
      '-k ' + host + " -p 55436 -h ''",
      '-w',
      'start',
    ])
}
export function pool(user = 'fleet_app', database = 'fleet_lab') {
  if (!['fleet_lab', 'fleet_test', 'postgres'].includes(database)) throw Error('Base fuera de laboratorio')
  return new pg.Pool({
    user,
    host,
    port: 55436,
    database,
    ssl: false,
    statement_timeout: 9000,
    connectionTimeoutMillis: 3500,
    options: '-c search_path=fleet,public',
  })
}
