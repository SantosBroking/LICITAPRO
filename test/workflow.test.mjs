import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { run } from '../api/service.mjs'
import { pool } from '../api/local.mjs'
import { setup, testPDF } from '../api/setup.mjs'
import { withIdentity } from '../api/adapter.mjs'
import { optimize, cash } from '../src/domain.js'
test('El reparto maximiza cobertura y después minimiza costo con flete fijo', () => {
  const bid = (id, qty, cost, freight) => ({ id, qty, cost, freight })
  assert.deepEqual(optimize([bid('A', 4, 495380, 9500), bid('B', 8, 521730, 22000)], 6), {
    qty: 6,
    cost: 3056480,
    take: [
      { id: 'A', qty: 4 },
      { id: 'B', qty: 2 },
    ],
  })
  assert.deepEqual(optimize([bid('A', 1, 1, 1000), bid('B', 4, 5, 5)], 4).take, [{ id: 'B', qty: 4 }])
  assert.equal(optimize([bid('A', 1, 1, 20)], 10).qty, 1)
})
test('Los egresos del día preceden a los ingresos', () => {
  const flows = [
    { date: '2027-01-01', incoming: true, balance: 8 },
    { date: '2027-01-01', incoming: false, balance: 9 },
  ]
  assert.equal(cash(flows, 5, 0).need, 4)
  assert.equal(cash(flows, 5, 10).closing, 4)
})
test('Dos partidas, órdenes, devolución, entrega parcial, conciliación y autorización en PostgreSQL', async (t) => {
  await setup('fleet_test')
  const org = 'BROKING',
    db = pool('fleet_app', 'fleet_test'),
    pdf = await testPDF(),
    key = randomUUID().slice(0, 8).toUpperCase()
  let now = '2027-01-01'
  const send = (c, subject = 'sa') => run(db, subject, c, now)
  const read = () => send({ org, action: 'read' })
  let s = await read(),
    job
  const cmd = (action, x, j = job) => ({ org, id: randomUUID(), action, x, pdf, rev: s.rev, job: j })
  const act = async (k, x, who = 'sa') => {
    const c = cmd(k, x)
    s = await send(c, who)
    return c.id
  }
  const deny = async (c, who = 'sa', code = 422) => assert.rejects(send(c, who), (e) => e.status === code)
  const pick = () => s.jobs.find((r) => r.id === job),
    line = (sku) => pick().lines.find((l) => l.sku === sku)
  const base = {
    title: 'T ' + key,
    customer: 'Prueba',
    due: '2027-01-15',
    owner: 'sa',
    terms: 10,
    lines: ['bus', 'patrol'].map((sku) => ({ sku, qty: 2, prep: 2, cost: 100, price: 150 })),
  }
  try {
    await deny({ ...cmd('create', base), actor: 'sa' }, 'mm', 403)
    await deny({ org: 'SATHRI', action: 'read' }, 'lv', 403)
    await deny(cmd('read'), 'unknown', 403)
    const first = cmd('create', base)
    const versions = await Promise.all([send(first), send(first)])
    assert.equal(versions[0].rev, versions[1].rev)
    job = first.id
    s = await read()
    assert.equal(pick().sale, 60000)
    await deny({ ...first, x: { ...base, title: 'alterada' } }, 'sa', 409)
    await deny(cmd('award', { ref: key }), 'lv', 403)
    await deny({ ...cmd('award', { ref: key }), pdf: undefined })
    const award = await act('award', { ref: key })
    await deny({ org, action: 'download', id: award }, 'mm', 403)
    const other = await act('create', { ...base, title: 'B ' + key })
    const a = job
    job = other
    await act('award', { ref: key + '-B' })
    job = a
    await act('stock', { sku: 'bus', vins: key + '1 ' + key + '2', ref: key, location: 'Patio' })
    await act('stock', { sku: 'bus', spec: 'OTRA', vins: key + 'X', ref: key, location: 'Patio' })
    assert.equal(
      line('bus').available.some((v) => v.vin === key + 'X'),
      false,
    )
    const units = line('bus')
      .available.filter((v) => v.vin.startsWith(key))
      .map((v) => v.id)
    const jobs = [pick(), s.jobs.find((j) => j.id === other)]
    const race = await Promise.allSettled(
      jobs.map((j) => send(cmd('hold', { units, line: j.lines.find((l) => l.sku === 'bus').id }, j.id))),
    )
    assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal(race.find((r) => r.status === 'rejected').reason.status, 409)
    s = await read()
    if (line('bus').need) {
      job = other
      await act('release', { units, line: line('bus').id, reason: 'Ajuste' })
      job = a
      await act('hold', { units, line: line('bus').id })
    }
    await deny(
      cmd(
        'hold',
        { units, line: s.jobs.find((j) => j.id === other).lines.find((l) => l.sku === 'bus').id },
        other,
      ),
      'sa',
      404,
    )
    await t.test('Una sola solicitud obtiene la reserva y no puede duplicarse', () =>
      assert.equal(line('bus').need, 0),
    )
    const lid = line('patrol').id
    const bid = {
      line: lid,
      supplier: 'Taller',
      qty: 2,
      cost: '102.55',
      freight: 8,
      arrival: '2027-01-02',
      valid: '2027-01-04',
    }
    const late = await act('quote', { ...bid, arrival: '2027-01-14' })
    const order = { line: lid, ref: 'OC' + key, qty: 2, due: '2027-01-08', reason: 'Plazo aceptable' }
    await deny(cmd('buy', { ...order, quote: late }))
    const quote = await act('quote', bid)
    const oc = await act('buy', { ...order, quote })
    assert.equal(pick().commit, 21310)
    const receive = { line: lid, order: oc, vins: key + '3 ' + key + '2', ref: key, location: 'Patio' }
    await deny(cmd('receive', receive), 'sa', 409)
    assert.equal(
      (await read()).stock.some((v) => v.vin === key + '3'),
      false,
    )
    await act('receive', { ...receive, vins: key + '3 ' + key + '4' }, 'mm')
    await act('return', { line: lid, units: [line('patrol').units[0].id], reason: 'Golpe' }, 'mm')
    assert.equal(line('patrol').inbound, 1)
    await act('receive', { ...receive, vins: key + '5' }, 'mm')
    for (const l of pick().lines)
      await act('prepare', { line: l.id, units: l.units.map((v) => v.id), reason: 'Revisado' }, 'mm')
    const ship = { ref: 'AC' + key, units: pick().lines.map((l) => l.units[0].id) }
    await deny(cmd('deliver', ship))
    const doc = await act('submit', { label: 'V1', expires: now })
    const review = { doc, result: 'yes', reason: 'Verificado' }
    await deny(cmd('review', review), 'sa', 403)
    await act('review', review, 'cr')
    now = '2027-01-02'
    await deny(cmd('deliver', ship))
    const second = await act('submit', { label: 'V2', expires: '2027-02-02' }, 'mm')
    await act('review', { ...review, doc: second }, 'cr')
    const delivery = await act('deliver', ship, 'mm')
    assert.equal(pick().missing, 2)
    await deny(cmd('deliver', ship), 'sa', 404)
    await act('invoice', { ref: key, delivery }, 'cr')
    await deny(cmd('invoice', { ref: key + '-D', delivery }), 'cr')
    const last = await act(
      'deliver',
      { ref: 'AC2' + key, units: pick().lines.map((l) => l.units[1].id) },
      'mm',
    )
    await act('invoice', { ref: key + 'F', delivery: last })
    await act('promise', { delivery, date: '2027-01-04', reason: 'Aceptado' })
    const entry = await act('settle', { target: delivery, amount: 200, ref: key + '-A' })
    await deny(cmd('settle', { target: delivery, amount: 101, ref: key + '-B' }))
    assert.equal(pick().receivable, 40000)
    await act('scenario', { opening: 50, delay: 20, label: key })
    await act('reverse', { entry, reason: 'Corrección' })
    for (const [target, amount] of [
      [delivery, 300],
      [last, 300],
      [oc, 213.1],
    ])
      await act('settle', { target, amount, ref: key + target })
    assert.equal(pick().phase, 4)
    const restricted = await send({ org, action: 'read' }, 'mm')
    assert.doesNotMatch(
      JSON.stringify(restricted),
      /"(amount|commit|price|cost|budget|detail|balance|freight|sale|receivable|payable)":/,
    )
    const privateHost = withIdentity({
      pool: db,
      stage: 'isolated',
      verify: async () => ({ subject: 'sa', active: true, organizations: ['BROKING'] }),
    })
    await assert.rejects(privateHost('fixture', { org: 'SATHRI', action: 'read' }), (e) => e.status === 403)
    assert.equal((await privateHost('fixture', { org, action: 'read' })).actor.id, 'sa')
    await assert.rejects(
      withIdentity({ pool: db })('fixture', { org, action: 'read' }),
      (e) => e.status === 503,
    )
    await assert.rejects(db.query('update people set active=true'), (e) => e.code === '42501')
    await assert.rejects(db.query('delete from events'), (e) => e.code === '42501')
    assert.equal((await db.query('select * from events')).rowCount, 0)
    const different = pool('fleet_app', 'fleet_test')
    try {
      assert.equal((await run(different, 'sa', { action: 'download', org, id: award })).pdf, pdf)
      const restored = await run(different, 'sa', { action: 'read', org })
      assert.equal(restored.jobs.find((j) => j.id === job).phase, 4)
      assert.ok(restored.trials.find((r) => r.label === key))
    } finally {
      await different.end()
    }
  } finally {
    await db.end()
  }
})
import { impact } from '../src/workshop.js'
test('La propuesta urgente desplaza el trabajo existente con un puesto, con dos ambos caben', () => {
  const job = (id, due, award) => ({
    id,
    title: id,
    award,
    due,
    missing: 1,
    lines: [{ prep: 2, need: 0, units: [{ ready: false }], orders: [], quotes: [] }],
  })
  const s = {
    today: '2027-02-01',
    jobs: [job('A', '2027-02-04', true), job('B', '2027-02-03', false)],
    stock: [],
  }
  assert.equal(impact(s, 1, 'B')[0].extraLate, 1)
  assert.equal(impact(s, 2, 'B')[0].extraLate, 0)
})

import { blank, initialSheet } from '../src/pricing.js'
test('Dos partidas de la misma clase, cambios de ficha, permisos y entregas al centavo', async () => {
  await setup('fleet_test')
  const db = pool('fleet_app', 'fleet_test'),
    org = 'BROKING',
    key = randomUUID().slice(0, 8).toUpperCase()
  const send = (cmd, actor = 'sa') => run(db, actor, { org, ...cmd }, '2027-01-01')
  try {
    const pdf = await testPDF()
    let state = await send({ action: 'read' }),
      job
    const pick = () => state.jobs.find((j) => j.id === job)
    const act = async (action, x, actor) => {
      const id = randomUUID()
      state = await send({ job, action, id, x, pdf, rev: state.rev }, actor)
      return id
    }
    const sheet = initialSheet(null, 2027, key)
    const common = { ...blank(2027, true), brand: 'Prueba', model: 'Modelo', cost: 232000, spec: key }
    sheet.lines[0] = {
      ...common,
      qty: 3,
      mode: 'cap',
      cap: 900000.01,
      equipment: [{ name: 'Bocina', qty: 2, cost: 5800, taxable: true }],
    }
    sheet.lines[2] = { ...common, qty: 2, mode: 'percent', percent: 10 }
    sheet.lines[3] = { ...common, active: false, model: 'Alternativa' }
    const x = { title: key, customer: 'Prueba', owner: 'sa', due: '2027-02-10', terms: 30, sheet }
    job = await act('create', x)
    assert.equal(pick().sale, 141040001)
    assert.equal(pick().budget, 119480000)
    assert.deepEqual(
      pick().lines.map((l) => l.slot),
      [1, 3],
    )
    const [first, third] = pick().lines
    await assert.rejects(act('create', x), /folio/)
    await assert.rejects(act('revise', { sheet }, 'mm'), (e) => e.status === 403)
    const restricted = (await send({ action: 'read' }, 'mm')).jobs.find((j) => j.id === job)
    assert.doesNotMatch(
      JSON.stringify(restricted),
      /"(sale_total|sheet|calculation|price|cost|budget|sale)":/,
    )
    assert.deepEqual(restricted.lines[0].equipment, [{ name: 'Bocina', qty: 2 }])
    await act('quote', {
      line: third.id,
      supplier: 'Prueba',
      arrival: '2027-01-10',
      valid: '2027-01-04',
      qty: 2,
      cost: 230000,
      freight: 0,
    })
    sheet.lines[2].percent = 12
    await act('revise', { sheet }, 'lv')
    assert.equal(pick().lines[1].quotes[0].issue, '')
    sheet.lines[2].version = 'Nacional'
    await act('revise', { sheet })
    assert.equal(pick().lines[1].quotes[0].issue, 'Ficha anterior')
    sheet.lines[2].active = false
    await act('revise', { sheet })
    assert.equal(pick().qty, 3)
    assert.equal(pick().sheet.lines[3].model, 'Alternativa')
    sheet.lines[2].active = true
    await act('revise', { sheet })
    assert.equal(pick().lines[1].id, third.id)
    assert.equal(pick().lines[1].plan.qty, 0)
    await act('award', { ref: key })
    await assert.rejects(act('revise', { sheet }), (e) => e.status === 409)
    await act('stock', {
      sku: 'pickup',
      spec: key,
      vins: [1, 2, 3, 4].map((n) => key + n).join(','),
      ref: key,
      location: 'Patio',
    })
    assert.equal(pick().free, 4)
    assert.equal(new Set(pick().lines.flatMap((l) => l.suggested)).size, 4)
    const units = pick().lines[0].suggested
    await act('hold', { line: first.id, units })
    await act('prepare', { line: first.id, units, reason: 'Lista' })
    const doc = await act('submit', { label: 'Acta', expires: '2027-02-10' })
    await act('review', { doc, result: 'yes', reason: 'Completo' }, 'cr')
    for (const [i, id] of units.entries()) await act('deliver', { units: [id], ref: key + '-E' + i }, 'mm')
    state = await send({ action: 'read' })
    assert.equal(
      pick().deliveries.reduce((acc, d) => acc + d.amount, 0),
      90000001,
    )
  } finally {
    await db.end()
  }
})

test('Equipo por sociedad, salidas controladas y cotizaciones sin consumo de existencias', async () => {
  await setup('fleet_test')
  const db = pool('fleet_app', 'fleet_test')
  const id = randomUUID().slice(0, 8).toUpperCase()
  const read = (org = 'BROKING', who = 'sa') => run(db, who, { org, action: 'read' })
  try {
    let s = await read()
    const act = async (action, x, subject = 'sa') =>
      (s = await run(db, subject, { org: 'BROKING', id: randomUUID(), rev: s.rev, action, x }))
    const product = () => s.catalog.find((p) => p.id === id)
    const item = { code: id, category: 'Iluminación', name: 'Lámpara de prueba', cost: 180.5, qty: 6 }
    await assert.rejects(act('newProduct', item, 'mm'), (e) => e.status === 403)
    await act('newProduct', item, 'lv')
    await assert.rejects(act('newProduct', item), /ya existe/)
    assert.equal(product().stock, 6)
    assert.equal(
      (await read('SATHRI')).catalog.some((p) => p.id === id),
      false,
    )
    assert.equal((await read('BROKING', 'mm')).catalog.find((p) => p.id === id).cost, undefined)
    const out = { product: id, direction: 'out', qty: 4, reason: 'Taller' }
    await act('equipmentMove', out)
    await assert.rejects(act('equipmentMove', out), /supera las existencias/)
    assert.equal(product().stock, 2)
    const sheet = initialSheet(null, 2027, id)
    const kit = { name: item.name, cost: item.cost, qty: 2, productId: id, taxable: true }
    sheet.lines[0] = { ...blank(2027, true), qty: 3, cost: 500000, direct: 605000, equipment: [kit] }
    const x = { sheet, title: id, customer: 'Ejemplo', terms: 10, due: '2090-01-01', owner: 'sa' }
    sheet.lines[0].equipment.push(kit)
    await assert.rejects(act('create', x), /ya está seleccionado/)
    sheet.lines[0].equipment = [{ ...kit, productId: 'NO-EXISTE' }]
    await assert.rejects(act('create', x), /catálogo de esta sociedad/)
    sheet.lines[0].equipment = [kit]
    await act('create', x)
    assert.equal(product().stock, 2)
    const job = (await read()).jobs.find((j) => j.title === id)
    assert.equal(job.budget, 150108300)
    assert.equal(job.sheet.lines[0].equipment[0].productId, id)
    await act('equipmentMove', { ...out, direction: 'in' })
    assert.equal(product().stock, 6)
  } finally {
    await db.end()
  }
})
