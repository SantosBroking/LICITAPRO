import {
  initialSheet,
  normalizeSheet,
  priceLine,
  technicalKey,
  totalForUnits,
  blank,
} from '../src/pricing.js'
import { randomUUID, createHash } from 'node:crypto'
import { impact } from '../src/workshop.js'
import { read, right } from './read.mjs'
import { add, cash, types } from '../src/domain.js'
export function dateMX() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Mexico_City' }).format(new Date())
}
export class Denied extends Error {
  constructor(message, status = 422) {
    super(message)
    this.status = status
  }
}
export function check(test, msg = 'Revisa los datos de la solicitud.', status) {
  if (!test) throw new Denied(msg, status)
}
function str(x, n = 100) {
  check(
    typeof x === 'string' && x.trim().length > 0 && x.trim().length <= n && !/[\x00-\x1f]/.test(x),
    'Falta un texto obligatorio o es demasiado largo.',
  )
  return x.trim()
}
function code(x) {
  return str(x, 48).toUpperCase()
}
function integer(n, min = 1, max = 150) {
  check(
    /^\d+$/.test(String(n)) && +n >= min && +n <= max,
    'Se requiere un entero de ' + min + ' a ' + max + '.',
  )
  return +n
}
function mx(x, zero = false) {
  check(/^\d{1,10}(\.\d\d?)?$/.test(String(x)) && (zero || +x > 0), 'Verifica los importes en MXN.')
  return Math.round(+x * 100)
}
function day(x, min = '2020-01-01', max = '2190-01-01') {
  check(
    /^\d{4}-\d\d-\d\d$/.test(x) && x >= min && x <= max && Number.isFinite(Date.parse(x)) && add(x, 0) === x,
    'Fecha fuera de rango.',
  )
  return x
}
function find(rows, id) {
  const item = rows.find((r) => r.id === id)
  check(item, 'No se encontró la referencia en esta operación.', 404)
  return item
}
const hash = (x) => createHash('sha256').update(x).digest('hex')
export const needsFile = ['award', 'buy', 'submit', 'deliver', 'invoice']
export async function run(pool, subject, cmd, today = dateMX()) {
  const { org, action, id, x = {} } = cmd
  check(['BROKING', 'SATHRI'].includes(org) && typeof subject === 'string', 'Acceso restringido.', 403)
  const c = await pool.connect(),
    q = async (s, a = []) => (await c.query(s, a)).rows
  try {
    const write = !['read', 'download'].includes(action)
    await q(write ? 'begin' : 'begin isolation level repeatable read read only')
    await q("select set_config('fleet.org',$1,true),set_config('lock_timeout','4000',true)", [org])
    const [co] = await q('select revision from companies where enabled' + (write ? ' for update' : ''))
    const [a] = await q('select * from people where id=$1 and active', [subject])
    check(co && a, 'Perfil sin acceso a esta sociedad.', 403)
    const view = () => read(q, a, today, co.revision)
    if (action === 'download') {
      const [f] = await q('select action,body,sha from files join events using(org,id) where id=$1', [id])
      check(
        f && (['director', 'treasury', 'buyer'].includes(a.role) || ['submit', 'deliver'].includes(f.action)),
        'Documento restringido.',
        403,
      )
      check(hash(f.body) === f.sha, 'No se pudo verificar el archivo.', 409)
      await q('commit')
      return { pdf: f.body.toString('base64'), sha: f.sha }
    }
    if (write) {
      check(
        right[a.role].split(' ').includes(action),
        'Tu perfil no tiene permiso para registrar este cambio.',
        403,
      )
      check(typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) && x && typeof x === 'object')
      const digest = hash(JSON.stringify(cmd))
      const [prev] = await q('select actor,digest from events where id=$1', [id])
      if (prev) check(prev.digest === digest && prev.actor === subject, 'Identificador ya utilizado.', 409)
      else {
        check(cmd.rev === co.revision, 'La operación cambió en otra sesión. Actualiza antes de repetir.', 409)
        let buf
        if (needsFile.includes(action)) {
          check(typeof cmd.pdf === 'string' && cmd.pdf.length < 2800000, 'Adjunta el PDF de respaldo.')
          buf = Buffer.from(cmd.pdf, 'base64')
          check(
            buf.length <= 2097152 &&
              buf.subarray(0, 5).toString() === '%PDF-' &&
              buf.subarray(-1024).includes('%%EOF'),
            'Se requiere un PDF de hasta 2 MB.',
          )
        }
        const state = await view()
        const job = await apply({ q, cmd, a, state, today, org })
        co.revision++
        await q(
          'insert into events(org,id,revision,actor,action,job,detail,digest) values($1,$2,$3,$4,$5,$6,$7,$8)',
          [org, id, co.revision, subject, action, job, x, digest],
        )
        if (buf) await q('insert into files values($1,$2,$3,$4)', [org, id, hash(buf), buf])
        await q('update companies set revision=$1', [co.revision])
      }
    }
    const result = await view()
    await q('commit')
    return result
  } catch (e) {
    await q('rollback').catch(() => {})
    if (e.constraint === 'quote_folio')
      throw new Denied('Este folio ya existe en la sociedad. Elige otro.', 409)
    if (e.code === '23505')
      throw new Denied('Referencia, VIN o partida duplicados. Se canceló toda la captura.', 409)
    if (['55P03', '40P01', '40001'].includes(e.code))
      throw new Denied('Conflicto con otra sesión. Actualiza e inténtalo de nuevo.', 409)
    if (e.code === '22P02') throw new Denied('Identificador inválido.')
    throw e
  } finally {
    c.release()
  }
}
async function apply({ q, cmd, a, state: s, today, org }) {
  const { action: k, id, x } = cmd
  const addRow = async (table, data) => {
    const obj = { org, id, ...data }
    await q(
      'insert into ' +
        table +
        '(' +
        Object.keys(obj).join(',') +
        ') values (' +
        Object.keys(obj)
          .map((_, i) => '$' + (i + 1))
          .join(',') +
        ')',
      Object.values(obj),
    )
  }
  if (k === 'newProduct') {
    const ref = code(x.code)
    check(
      /^[A-Z0-9_-]{1,32}$/.test(ref),
      'Usa una clave de hasta 32 letras, números, guiones o guiones bajos.',
    )
    check(!s.catalog.some((p) => p.id === ref), 'Esta clave de equipo ya existe.', 409)
    str(x.category, 40)
    str(x.name)
    check(typeof x.cost === 'string' || typeof x.cost === 'number')
    mx(x.cost)
    integer(x.qty, 0, 1000000)
    return null
  }
  if (k === 'equipmentMove') {
    const p = find(s.catalog, x.product)
    check(p.stock !== null, 'El concepto no tiene existencias físicas.')
    check(['in', 'out'].includes(x.direction))
    const qty = integer(x.qty, 1, 1000000)
    check(x.direction === 'in' || qty <= p.stock, 'La salida supera las existencias.')
    str(x.reason)
    return null
  }
  const member = () => find(s.people, x.owner).id
  if (k === 'create' || k === 'revise') {
    const current = k === 'revise' ? find(s.jobs, cmd.job) : null
    check(
      !current || current.phase === 0,
      'Las partidas se fijan al registrar el fallo o descartar la operación.',
      409,
    )
    const job = current?.id || id
    const number = current?.number ?? 1001 + s.jobs.length
    const year = Number(today.slice(0, 4))
    let input = x.sheet
    // Backwards-compatible import of a direct unit-price request from the first build.
    if (!current && !input && Array.isArray(x.lines)) {
      input = initialSheet(null, year, number)
      input.lines = x.lines.map((l) => ({
        ...blank('', true),
        sku: l?.sku,
        type: types[l?.sku],
        spec: l?.spec || 'BASE',
        qty: l?.qty,
        cost: l?.cost,
        prep: l?.prep,
        mode: 'direct',
        direct: l?.price,
      }))
    }
    let sheet
    try {
      sheet = normalizeSheet(input)
    } catch (e) {
      throw new Denied(e.message)
    }
    const catalog = new Map(s.catalog.map((p) => [p.id, p.name]))
    for (const line of sheet.lines)
      for (const item of line.equipment) {
        if (item.productId)
          check(
            catalog.get(item.productId) === item.name,
            'La clave y el nombre del equipo deben coincidir con el catálogo de esta sociedad.',
          )
      }
    if (current) {
      await q('update jobs set sheet=$1 where id=$2', [sheet, job])
    } else {
      await addRow('jobs', {
        title: str(x.title, 70),
        customer: str(x.customer, 70),
        owner: member(),
        due: day(x.due, today),
        terms: integer(x.terms, 0, 365),
        number,
        created: today,
        sheet,
      })
    }
    const old = current ? initialSheet(current, year, number).lines : []
    const saved = await q('select slot,id,enabled from lines where job=$1', [job])
    for (const row of saved) {
      if (row.enabled && !sheet.lines[row.slot - 1]?.active)
        await q('update lines set enabled=false,edition=edition+1 where id=$1', [row.id])
    }
    for (const [index, l] of sheet.lines.entries()) {
      if (!l.active) continue
      const slot = index + 1
      const row = saved.find((r) => r.slot === slot)
      const price = priceLine(l)
      if (row) {
        const invalidate = row.enabled && technicalKey(old[index]) !== technicalKey(l)
        await q(
          'update lines set enabled=true, sku=$2,spec=$3,qty=$4,prep=$5,cost=$6,price=$7,sale_total=$8,edition=edition+$9 where id=$1',
          [row.id, l.sku, l.spec, l.qty, l.prep, price.cost, price.unit, price.total, invalidate ? 1 : 0],
        )
      } else
        await addRow('lines', {
          id: randomUUID(),
          job,
          slot,
          sku: l.sku,
          spec: l.spec,
          qty: l.qty,
          prep: l.prep,
          cost: price.cost,
          price: price.unit,
          sale_total: price.total,
        })
    }
    return job
  }
  if (k === 'workshop') {
    const candidate = x.candidate || null,
      bays = integer(x.bays, 1, 50)
    if (candidate) check(find(s.jobs, candidate).phase === 0, 'Se necesita una propuesta en evaluación.')
    await addRow('simulations', {
      candidate,
      bays,
      day: today,
      rows: JSON.stringify(impact(s, bays, candidate)),
    })
    return candidate
  }
  if (k === 'scenario') {
    const params = { opening: mx(x.opening, true), delay: integer(x.delay, 0, 365), today }
    await addRow('trials', {
      label: str(x.label),
      params,
      result: { base: cash(s.flows, params.opening, 0), stress: cash(s.flows, params.opening, params.delay) },
    })
    return null
  }
  const j = k === 'stock' ? null : find(s.jobs, cmd.job)
  check(!j?.rejected, 'La operación está descartada.')
  if (k === 'assign') {
    str(x.reason)
    await q('update jobs set owner=$1 where id=$2', [member(), j.id])
    return j.id
  }
  if (k === 'reschedule') {
    check(j.missing > 0)
    str(x.reason)
    await q('update jobs set due=$1 where id=$2', [day(x.due, today), j.id])
    return j.id
  }
  if (['award', 'reject'].includes(k)) {
    check(!j.award, 'Ya se registró el fallo.')
    if (k === 'award') await q('update jobs set award=$1 where id=$2', [code(x.ref), j.id])
    else await q('update jobs set rejected=$1 where id=$2', [str(x.reason), j.id])
    return j.id
  }
  if (!['stock', 'quote'].includes(k)) check(j.award, 'Falta registrar el fallo externo.')
  const l = x.line ? find(j.lines, x.line) : null
  if (['quote', 'buy', 'hold', 'release', 'receive', 'return', 'prepare'].includes(k))
    check(l, 'Elige una partida.')
  if (k === 'quote') {
    check(l.need > 0 && l.quotes.length < 60, 'Sin necesidad abierta o se alcanzó el límite de propuestas.')
    await addRow('quotes', {
      line: l.id,
      edition: l.edition,
      supplier: str(x.supplier),
      qty: integer(x.qty),
      cost: mx(x.cost),
      freight: mx(x.freight, true),
      arrival: day(x.arrival, today),
      valid: day(x.valid, today),
    })
  } else if (k === 'buy') {
    const r = find(l.quotes, x.quote)
    check(!r.issue, 'La oferta no es elegible. ' + r.issue)
    check(!l.free, 'Reserva las existencias disponibles antes de comprar.')
    const qty = integer(x.qty, 1, Math.min(l.need, r.qty)),
      amount = qty * r.cost + r.freight
    str(x.reason, 300)
    await addRow('orders', { quote: r.id, qty, amount, ref: code(x.ref), due: day(x.due, today) })
  } else if (k === 'stock' || k === 'receive') {
    const o = k === 'receive' ? find(l.orders, x.order) : null,
      sku = o ? l.sku : x.sku
    check(Object.hasOwn(types, sku))
    const vins = String(x.vins || '')
      .toUpperCase()
      .trim()
      .split(/[\s,;]+/)
    check(
      vins.length <= (o ? o.left : 150) && vins.every((v) => /^[A-Z0-9-]{5,24}$/.test(v)),
      'Verifica los VIN y la cantidad pendiente.',
    )
    str(x.ref)
    for (const vin of vins)
      await addRow('vehicles', {
        id: randomUUID(),
        sku,
        vin,
        spec: l?.spec || code(x.spec || 'BASE'),
        location: str(x.location),
        line: l?.id || null,
        purchase: o?.id || null,
      })
  } else if (k === 'hold' || k === 'prepare' || k === 'release' || k === 'return') {
    const pool = k === 'hold' ? l.available : l.units.filter((u) => !u.delivery)
    check(
      Array.isArray(x.units) && x.units.length && new Set(x.units).size === x.units.length,
      'Elige unidades distintas.',
    )
    if (k === 'hold') check(x.units.length <= l.need, 'La reserva supera la cantidad faltante.')
    if (k !== 'hold') str(x.reason)
    for (const key of x.units) {
      const v = find(pool, key)
      if (k === 'hold') await q('update vehicles set line=$1 where id=$2', [l.id, key])
      if (k === 'release') {
        check(!v.purchase, 'Solo se libera inventario propio.')
        await q('update vehicles set line=null,ready=false where id=$1', [key])
      }
      if (k === 'prepare') {
        check(!v.ready)
        await q('update vehicles set ready=true where id=$1', [key])
      }
      if (k === 'return') {
        check(v.purchase, 'La unidad no proviene de una compra.')
        await q('update vehicles set returned=$1 where id=$2', [x.reason, key])
      }
    }
  } else if (k === 'submit') {
    await addRow('docs', { job: j.id, label: str(x.label), author: a.id, expires: day(x.expires, today) })
  } else if (k === 'review') {
    const doc = find(j.docs, x.doc)
    check(
      !doc.reviewer && doc.author !== a.id,
      'Se necesita una persona diferente para revisar una versión pendiente.',
      403,
    )
    check(['yes', 'no'].includes(x.result) && doc.expires >= today, 'La versión debe estar vigente.')
    await q('update docs set reviewer=$1,verdict=$2,note=$3 where id=$4', [
      a.id,
      x.result === 'yes',
      str(x.reason),
      doc.id,
    ])
  } else if (k === 'deliver') {
    check(j.valid, 'Se necesita un expediente vigente validado por otra persona.')
    check(
      Array.isArray(x.units) && x.units.length && new Set(x.units).size === x.units.length,
      'Selecciona los VIN del acta.',
    )
    const units = j.lines.flatMap((l) => l.units).filter((v) => v.ready && !v.delivery)
    // Allocate any rounding remainder across partial acts without changing the approved lot total.
    const counts = new Map()
    for (const u of x.units) {
      const unit = find(units, u)
      counts.set(unit.line, 1 + (counts.get(unit.line) || 0))
    }
    let amount = 0
    for (const [lineId, count] of counts) {
      const { qty, shipped } = find(j.lines, lineId)
      const [row] = await q('select sale_total from lines where id=$1', [lineId])
      amount +=
        totalForUnits(row.sale_total, qty, shipped + count) - totalForUnits(row.sale_total, qty, shipped)
    }
    await addRow('deliveries', { job: j.id, amount, ref: code(x.ref), issued: today })
    await q('update vehicles set delivery=$1 where id=any($2::uuid[])', [id, x.units])
  } else if (k === 'invoice') {
    const d = find(j.deliveries, x.delivery)
    check(!d.invoice, 'Esta entrega ya fue facturada.')
    await q('update deliveries set invoice=$1,due=$2 where id=$3', [code(x.ref), add(today, j.terms), d.id])
  } else if (k === 'promise') {
    const d = find(j.deliveries, x.delivery)
    check(d.balance > 0)
    str(x.reason)
    await q('update deliveries set promise=$1 where id=$2', [day(x.date, today), d.id])
  } else if (k === 'settle') {
    const r = find([...j.deliveries, ...j.orders], x.target),
      amount = mx(x.amount)
    check(amount <= r.balance, 'El importe supera el saldo documentado.')
    await addRow('entries', { target: r.id, amount, ref: code(x.ref), posted: today })
  } else if (k === 'reverse') {
    const e = find(j.entries, x.entry)
    check(!e.reversed, 'El registro ya fue corregido.')
    await q('update entries set reversed=$1 where id=$2', [str(x.reason), e.id])
  } else throw new Denied('Operación desconocida.')
  return j?.id || null
}
