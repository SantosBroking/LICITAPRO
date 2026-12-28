import { types } from './domain.js'

export const modes = {
  amount: 'Utilidad deseada $',
  percent: 'Utilidad deseada %',
  cap: 'Techo presupuestal',
  direct: 'Venta directa',
}
export const targetLabels = {
  amount: 'Utilidad por unidad sin IVA',
  percent: 'Utilidad sobre costo sin IVA (%)',
  cap: 'Techo total con IVA',
  direct: 'Venta unitaria con IVA',
}
export const lineLimit = 40
export const blank = (year, active = false) => ({
  active,
  sku: 'pickup',
  type: 'Pickup especial',
  brand: '',
  model: '',
  year,
  version: '',
  color: '',
  spec: 'BASE',
  qty: 1,
  prep: 2,
  cost: '',
  list: '',
  mode: 'direct',
  amount: '',
  percent: '',
  cap: '',
  direct: '',
  equipment: [],
})
export const titleOf = (l) => [l.brand, l.model].filter(Boolean).join(' ') || l.type || types[l.sku]
export const description = (l) =>
  ['P' + l.slot, l.type || types[l.sku], [l.brand, l.model, l.version].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(' · ')
export function initialSheet(j, year, number) {
  if (j?.sheet) return structuredClone(j.sheet)
  const lines = (j?.lines || []).map((l) => ({
    ...blank('', true),
    sku: l.sku,
    type: types[l.sku],
    spec: l.spec,
    qty: l.qty,
    prep: l.prep,
    cost: l.cost / 100,
    mode: 'direct',
    direct: l.price / 100,
  }))
  while (lines.length < 5) lines.push(blank(year, lines.length === 0))
  return {
    folio: 'COT-' + year + '-' + number,
    agency: '',
    recipient: j?.customer || '',
    seller: '',
    email: '',
    lines,
  }
}
function assert(valid, message) {
  if (!valid) throw Error(message)
}
function text(val, n = 70) {
  assert(
    typeof val === 'string' && val.trim().length <= n && !/[\x00-\x1f]/.test(val),
    'Verifica el texto y su longitud.',
  )
  return val.trim()
}
function integer(v, min, max, label) {
  assert(
    ['string', 'number'].includes(typeof v) && /^\d+$/.test(String(v)) && +v >= min && +v <= max,
    label + ' debe estar entre ' + min + ' y ' + max + '.',
  )
  return +v
}
// Inputs are MXN. Arithmetic uses hundredths and exact rational tax factors.
// A monetary rounding happens at the lot, not once for every unit.
function decimal(v, label, required = false, max = 9999999999.99) {
  if (v === '' || v == null) {
    assert(!required, 'Falta ' + label + '.')
    return ''
  }
  assert(
    ['string', 'number'].includes(typeof v) &&
      /^\d{1,10}(\.\d{1,2})?$/.test(String(v)) &&
      +v <= max &&
      (!required || +v > 0),
    'Revisa ' + label + '. Usa hasta dos decimales.',
  )
  return +v
}
const cents = (v) => Math.round(Number(v || 0) * 100)
function halfUp(n, d) {
  return n < 0n ? -halfUp(-n, d) : Number((n + d / 2n) / d)
}
export function totalForUnits(total, qty, n) {
  return halfUp(BigInt(total) * BigInt(n), BigInt(qty))
}
export function priceLine(l) {
  const cost = cents(l.cost)
  const fees = l.equipment.reduce(
    (v, e) => {
      const c = cents(e.cost) * Number(e.qty || 0)
      v.gross += c
      if (!e.taxable) v.exempt += c
      return v
    },
    { gross: 0, exempt: 0 },
  )
  const gross = fees.gross + cost
  assert(Number.isSafeInteger(gross) && gross <= 999999999999, 'El costo por unidad supera el límite.')
  const taxBasis = BigInt(gross) * 100n + BigInt(fees.exempt) * 16n
  const n = BigInt(l.qty)
  // Keep fractional cents until each lot-level result is rounded.
  const scale = 1000000n
  let raw
  switch (l.mode) {
    case 'cap':
      raw = BigInt(cents(l.cap)) * scale
      break
    case 'amount':
      raw = (taxBasis + 116n * BigInt(cents(l.amount))) * n * 10000n
      break
    case 'percent':
      raw = taxBasis * (10000n + BigInt(cents(l.percent))) * n
      break
    case 'direct':
      raw = BigInt(cents(l.direct)) * n * scale
      break
    default:
      throw Error('Selecciona un modo de precio.')
  }
  const total = halfUp(raw, scale)
  assert(
    Number.isSafeInteger(total) && total <= 999999999999,
    'El total de la partida supera el límite de captura.',
  )
  const beforeTax = halfUp(raw * 100n, scale * 116n)
  const netCost = halfUp(taxBasis * n, 116n)
  const gain = halfUp(raw * 100n - taxBasis * n * scale, scale * 116n)
  return {
    cost,
    unit: halfUp(BigInt(total), n),
    total,
    budget: gross * l.qty,
    kit: fees.gross,
    netCost,
    beforeTax,
    vat: total - beforeTax,
    gain,
    saving: l.list ? cents(l.list) - cost : null,
  }
}
export function validateLine(input) {
  const l = input
  assert(
    l && typeof l.active === 'boolean' && typeof l.sku === 'string' && Object.hasOwn(types, l.sku),
    'Selecciona la clase de vehículo.',
  )
  assert(typeof l.mode === 'string' && Object.hasOwn(modes, l.mode), 'Selecciona un modo de precio.')
  const line = { active: l.active, sku: l.sku, mode: l.mode }
  for (const key of ['type', 'brand', 'model', 'color', 'version']) line[key] = text(l[key] ?? '')
  line.spec = text(l.spec ?? '', 48).toUpperCase()
  assert(!l.active || line.spec, 'Indica la ficha técnica compatible.')
  line.year = l.year === '' ? '' : integer(l.year, 1900, 2200, 'El año')
  line.qty = l.qty === '' && !l.active ? '' : integer(l.qty, l.active ? 1 : 0, 150, 'La cantidad')
  line.prep = l.prep === '' && !l.active ? '' : integer(l.prep, 0, 90, 'Los días en taller')
  line.cost = decimal(l.cost, 'el costo de flotilla', l.active)
  line.list = decimal(l.list, 'el precio de lista')
  for (const key of Object.keys(modes))
    line[key] = decimal(
      l[key],
      targetLabels[key].toLowerCase(),
      l.active && l.mode === key && ['cap', 'direct'].includes(key),
      key === 'percent' ? 10000 : undefined,
    )
  assert(Array.isArray(l.equipment) && l.equipment.length <= 60, 'Se admiten hasta 60 conceptos por partida.')
  const products = new Set()
  line.equipment = l.equipment.map((e) => {
    assert(e && typeof e.taxable === 'boolean', 'Verifica el IVA del equipo.')
    const name = text(e.name, 100)
    if (e.productId !== undefined) {
      assert(
        typeof e.productId === 'string' && /^[A-Z0-9_-]{1,32}$/.test(e.productId),
        'Verifica la clave del equipo.',
      )
      assert(!products.has(e.productId), 'El equipo ya está seleccionado. Ajusta la cantidad por vehículo.')
      products.add(e.productId)
    }
    assert(name || !l.active, 'Escribe el nombre del equipo.')
    return {
      ...(e.productId ? { productId: e.productId } : {}),
      name,
      taxable: e.taxable,
      qty: integer(e.qty, 1, 1000, 'La cantidad de equipo'),
      cost: decimal(e.cost, 'el costo del equipo', l.active),
    }
  })
  if (l.active) {
    const calc = priceLine(line)
    assert(calc.total >= line.qty, 'Revisa el importe de venta.')
  }
  return line
}
export function normalizeSheet(input) {
  assert(
    input && Array.isArray(input.lines) && input.lines.length > 0 && input.lines.length <= lineLimit,
    'Revisa la cantidad de partidas.',
  )
  const data = { folio: text(input.folio, 48).toUpperCase() }
  assert(data.folio, 'Falta el folio de la cotización.')
  for (const key of ['agency', 'recipient', 'seller', 'email']) data[key] = text(input[key] ?? '', 100)
  assert(!data.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email), 'Verifica el correo del vendedor.')
  data.lines = input.lines.map((l, i) => {
    try {
      return validateLine(l)
    } catch (e) {
      throw Error('P' + (i + 1) + ' · ' + e.message)
    }
  })
  assert(
    data.lines.some((l) => l.active),
    'Activa al menos una partida.',
  )
  return data
}
export function technicalKey(l) {
  return JSON.stringify([l.sku, l.spec, l.type, l.brand, l.model, l.year, l.version, l.color])
}
