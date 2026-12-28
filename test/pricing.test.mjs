import test from 'node:test'
import assert from 'node:assert/strict'
import {
  blank,
  initialSheet,
  normalizeSheet,
  priceLine,
  totalForUnits,
  validateLine,
} from '../src/pricing.js'

const line = {
  ...blank(2026, true),
  qty: 2,
  list: 124500,
  cost: 116000,
  amount: 10000,
  percent: 10,
  cap: 267800.37,
  direct: 145000,
  equipment: [
    { name: 'Radio', qty: 2, cost: 5800, taxable: true },
    { name: 'Accesorio', qty: 1, cost: 1000, taxable: false },
  ],
}
test('Precio con equipo por unidad, con y sin IVA, por los cuatro métodos', () => {
  for (const [mode, total] of Object.entries({
    amount: 28072000,
    percent: 28327200,
    cap: 26780037,
    direct: 29000000,
  })) {
    const price = priceLine(validateLine({ ...line, mode }))
    assert.equal(price.total, total)
    assert.equal(price.beforeTax + price.vat, total)
    assert.equal(price.netCost, 22200000)
    assert.equal(price.budget, 25720000)
    assert.equal(price.kit, 1260000)
    assert.equal(price.saving, 850000)
  }
  assert.equal(priceLine({ ...line, mode: 'amount' }).gain, 2000000)
  assert.equal(priceLine({ ...line, mode: 'percent' }).gain, 2220000)
  assert.equal(priceLine({ ...line, mode: 'percent', qty: 39, cost: 538459.37 }).gain, 185323754)
  assert.ok(priceLine({ ...line, mode: 'cap', cap: 10000 }).gain < 0)
})
test('Reparto acumulado de centavos bajo un techo indivisible', () => {
  const price = priceLine({ ...line, mode: 'cap', cap: 500000, qty: 3 })
  assert.equal(price.unit, 16666667)
  const until = (n) => totalForUnits(price.total, 3, n)
  assert.deepEqual([until(1), until(2) - until(1), until(3) - until(2)], [16666667, 16666666, 16666667])
})
test('Validaciones de ficha, datos de venta, equipo y partidas inactivas', () => {
  const sheet = initialSheet(null, 2026, 1010)
  assert.equal(sheet.lines.length, 5)
  assert.throws(() => normalizeSheet(sheet), /P1/)
  sheet.lines[0] = line
  assert.equal(normalizeSheet(sheet).lines.filter((l) => l.active).length, 1)
  for (const patch of [
    { qty: 0 },
    { qty: 151 },
    { cost: '1.001' },
    { cost: '-1' },
    { mode: 'cap', cap: '' },
    { mode: 'direct', direct: 0 },
    { mode: 'invalido' },
    { equipment: [{ ...line.equipment[0], name: '' }] },
    { equipment: [{ ...line.equipment[0], qty: 0 }] },
  ]) {
    assert.throws(() => validateLine({ ...line, ...patch }))
  }
  assert.throws(() => normalizeSheet({ ...sheet, lines: [blank(2026)] }), /Activa/)
  assert.throws(() => normalizeSheet({ ...sheet, lines: Array(41).fill(line) }))
  assert.throws(() => normalizeSheet({ ...sheet, email: 'ejemplo' }), /correo/)
})
