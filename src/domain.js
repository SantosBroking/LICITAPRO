export const types = {
  rescue: 'Ambulancia',
  pickup: 'Pickup 4×4',
  cargo: 'Camión de carga',
  van: 'Van de pasajeros',
  patrol: 'Patrulla',
  suv: 'SUV',
  service: 'Van de servicio',
  bus: 'Autobús',
  sedan: 'Sedán',
  motorcycle: 'Motocicleta',
  other: 'Otro',
}
export const phases = [
  'En evaluación',
  'Abastecimiento',
  'Preparación',
  'Entrega y cobro',
  'Finalizadas',
  'Descartadas',
]
export const names = {
  workshop: 'Carga del taller simulada',
  create: 'Alta de operación',
  revise: 'Partidas actualizadas',
  assign: 'Cambio de responsable',
  award: 'Fallo registrado',
  reject: 'Operación descartada',
  quote: 'Propuesta de proveedor',
  buy: 'Orden vinculada',
  newProduct: 'Alta de equipo',
  equipmentMove: 'Movimiento de equipo',
  stock: 'Ingreso a inventario',
  hold: 'Reserva de inventario',
  release: 'Liberación de reserva',
  receive: 'Recepción de compra',
  return: 'Devolución al proveedor',
  prepare: 'Preparación terminada',
  submit: 'Expediente presentado',
  review: 'Revisión de expediente',
  deliver: 'Entrega registrada',
  invoice: 'Factura vinculada',
  promise: 'Promesa de cobro',
  settle: 'Movimiento registrado',
  reverse: 'Movimiento corregido',
  scenario: 'Escenario de liquidez',
  reschedule: 'Fecha de entrega revisada',
}
export const add = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
export const days = (d, ref) => Math.round((Date.parse(d) - Date.parse(ref)) / 86400000)
export const sum = (arr, fn) => arr.reduce((a, x, i) => a + fn(x, i), 0)
export function optimize(quotes, need) {
  // Bounded allocation, with a single freight charge per chosen quote.
  let dp = Array(need + 1).fill(null)
  dp[0] = { cost: 0, take: [], qty: 0 }
  for (const q of quotes) {
    const next = dp.slice()
    for (const x of dp.filter(Boolean)) {
      for (let n = 1; n <= Math.min(q.qty, need - x.qty); n++) {
        const qty = x.qty + n,
          cost = x.cost + q.cost * n + q.freight
        if (!next[qty] || cost < next[qty].cost)
          next[qty] = { qty, cost, take: [...x.take, { id: q.id, qty: n }] }
      }
    }
    dp = next
  }
  return dp.findLast(Boolean)
}
export function cash(rows, opening, delay) {
  let balance = opening,
    low = opening,
    peak = null
  const flows = rows
    .map((r) => ({ ...r, date: r.incoming ? add(r.date, delay) : r.date }))
    .sort((a, b) => a.date.localeCompare(b.date) || Number(a.incoming) - Number(b.incoming))
  for (const f of flows) {
    balance += f.incoming ? f.balance : -f.balance
    if (balance < low) {
      low = balance
      peak = f.date
    }
    f.after = balance
  }
  return { flows, closing: balance, need: Math.max(0, -low), peak }
}
