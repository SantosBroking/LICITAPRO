import { equipmentCatalog } from './equipment.mjs'
import { priceLine } from '../src/pricing.js'
import { add, days, sum, optimize } from '../src/domain.js'
export const right = {
  director:
    'create revise newProduct equipmentMove assign award reject quote buy stock hold release receive return prepare submit review deliver invoice promise settle reverse scenario reschedule workshop',
  buyer: 'create revise newProduct equipmentMove quote stock hold release receive return submit',
  workshop: 'hold release receive return prepare submit deliver',
  treasury: 'review invoice promise settle reverse scenario',
  viewer: '',
}
export async function read(query, actor, today, rev) {
  const money = ['director', 'buyer', 'treasury'].includes(actor.role)
  const list = async (t) => query('select * from ' + t + ' order by id')
  const people = await query('select id,name,role from people where active order by name')
  const stock = await list('vehicles'),
    entries = await list('entries'),
    quotes = await list('quotes'),
    orders = await list('orders'),
    lines = await list('lines'),
    deliveries = await list('deliveries'),
    docs = await list('docs')
  const jobs = await query('select * from jobs order by number desc')
  const flows = []
  const posted = (x) =>
    sum(
      entries.filter((e) => e.target === x.id && !e.reversed),
      (e) => e.amount,
    )
  for (const j of jobs) {
    j.docs = docs.filter((d) => d.job === j.id).sort((a, b) => b.expires.localeCompare(a.expires))
    j.valid = j.docs.some((d) => d.verdict && d.expires >= today)
    j.deliveries = deliveries.filter((d) => d.job === j.id)
    j.lines = lines.filter((l) => l.job === j.id && l.enabled).sort((a, b) => a.slot - b.slot)
    // Matching lots share one pool. Never promise the same free VIN to two lines of this job.
    const allotted = new Set()
    for (const l of j.lines) {
      const spec = j.sheet?.lines[l.slot - 1]
      if (spec) {
        const { brand, model, year, version, color, type } = spec
        Object.assign(l, { brand, model, year, version, color, type })
        l.equipment = spec.equipment.map((e) => ({ name: e.name, qty: e.qty }))
        if (money) l.calculation = priceLine(spec)
      }
      l.quotes = quotes.filter((q) => q.line === l.id)
      l.orders = orders.filter((o) => l.quotes.some((q) => q.id === o.quote))
      l.units = stock.filter((v) => v.line === l.id && !v.returned)
      l.onHand = l.units.length
      l.available = stock.filter((v) => v.sku === l.sku && v.spec === l.spec && !v.line && !v.returned)
      l.ready = l.units.filter((v) => v.ready && !v.delivery).length
      l.shipped = l.units.filter((v) => v.delivery).length
      l.latest = add(j.due, -l.prep)
      for (const o of l.orders) {
        const q = l.quotes.find((q) => q.id === o.quote)
        o.left = o.qty - l.units.filter((v) => v.purchase === o.id).length
        o.supplier = q.supplier
        o.arrival = q.arrival
      }
      l.inbound = sum(l.orders, (o) => o.left)
      l.need = l.qty - l.onHand - l.inbound
      l.suggested = l.available
        .filter((v) => !allotted.has(v.id))
        .slice(0, l.need)
        .map((v) => v.id)
      l.suggested.forEach((id) => allotted.add(id))
      l.free = l.suggested.length
      for (const q of l.quotes) {
        q.issue =
          q.edition !== l.edition
            ? 'Ficha anterior'
            : l.orders.some((o) => o.quote === q.id)
              ? 'Utilizada'
              : q.valid < today
                ? 'Vencida'
                : q.arrival < today
                  ? 'Reconfirmar'
                  : q.arrival > l.latest
                    ? 'Fuera de plazo'
                    : ''
      }
      l.plan = optimize(
        l.quotes.filter((q) => !q.issue),
        l.need - l.free,
      )
      l.gap = l.need - l.free - l.plan.qty
      l.commit = sum(l.orders, (o) => o.amount)
    }
    for (const k of ['qty', 'onHand', 'ready', 'shipped', 'need', 'inbound', 'free', 'gap', 'commit'])
      j[k] = sum(j.lines, (l) => l[k])
    j.sale = sum(j.lines, (l) => l.sale_total)
    j.budget = sum(j.lines, (l) => l.calculation?.budget ?? l.qty * l.cost)
    j.missing = j.qty - j.shipped
    j.orders = j.lines.flatMap((l) => l.orders)
    const rows = [...j.orders, ...j.deliveries.filter((d) => d.invoice)]
    for (const r of rows) {
      r.balance = r.amount - posted(r)
      if (r.balance && money) {
        const expected = r.promise || r.due
        flows.push({
          job: j.id,
          title: j.title,
          id: r.id,
          ref: r.invoice || r.ref,
          balance: r.balance,
          date: expected < today ? today : expected,
          expected,
          incoming: !!r.invoice,
        })
      }
    }
    j.entries = entries.filter((e) => rows.some((r) => r.id === e.target))
    j.receivable = sum(j.deliveries, (d) => d.balance ?? d.amount)
    j.payable = sum(j.orders, (o) => o.balance)
    const unbilled = j.deliveries.find((d) => !d.invoice)
    const pending = j.docs.find((d) => d.verdict === null && d.expires >= today)
    const unready = j.onHand - j.shipped - j.ready
    const firstArrival = j.orders
      .filter((o) => o.left)
      .map((o) => o.arrival)
      .sort()[0]
    const prepDue = j.lines
      .filter((l) => l.need || l.inbound || l.units.some((v) => !v.ready))
      .map((l) => l.latest)
      .sort()[0]
    j.phase = j.rejected
      ? 5
      : !j.award
        ? 0
        : j.need || j.inbound
          ? 1
          : unready || (!j.valid && j.missing)
            ? 2
            : j.missing || j.receivable || j.payable
              ? 3
              : 4
    j.next = j.rejected
      ? 'Descartada'
      : !j.award
        ? 'Evaluar propuesta'
        : j.free
          ? 'Reservar existencias'
          : j.need
            ? j.gap
              ? 'Solicitar cotizaciones'
              : 'Ver propuesta de compra'
            : j.inbound
              ? 'Recibir unidades'
              : unready
                ? 'Verificar preparación'
                : !j.valid && j.missing
                  ? pending
                    ? 'Revisar expediente'
                    : 'Cargar expediente'
                  : j.missing
                    ? 'Registrar entrega'
                    : unbilled
                      ? 'Vincular factura'
                      : j.receivable
                        ? 'Gestionar cobranza'
                        : j.payable
                          ? 'Revisar pagos'
                          : 'Conciliada'
    j.date = !j.missing
      ? rows
          .filter((r) => r.balance)
          .map((r) => r.promise || r.due)
          .sort()[0] || j.due
      : [j.due, firstArrival, prepDue].filter(Boolean).sort()[0]
    j.late = j.phase < 4 && j.date < today
    j.risk =
      j.phase < 4 &&
      (j.late ||
        j.date === today ||
        !!(j.award && j.gap) ||
        j.lines.some((l) => l.orders.some((o) => o.left && o.arrival > l.latest)))
    j.delta = days(j.date, today)
  }
  const events = await query(
    'select e.id,e.revision,e.actor,e.job,e.action,e.at,e.detail,f.sha from events e left join files f using(org,id) order by e.revision desc',
  )
  const trials = money
    ? await query('select t.* from trials t join events e using(org,id) order by e.revision desc limit 30')
    : []
  const simulations = money
    ? await query(
        'select s.* from simulations s join events e using(org,id) order by e.revision desc limit 20',
      )
    : []
  const payload = {
    catalog: equipmentCatalog(events, money),
    simulations,
    rev,
    org: actor.org,
    actor,
    people,
    today,
    permissions: right[actor.role].split(' '),
    money,
    stock,
    jobs,
    flows,
    trials,
    events,
  }
  if (!money) {
    // Remove both money fields and sensitive file references before serialization.
    for (const j of jobs) {
      for (const k of ['sheet', 'budget', 'sale', 'commit', 'entries', 'terms', 'payable', 'receivable'])
        delete j[k]
      for (const l of j.lines) {
        for (const k of ['sale_total', 'calculation', 'price', 'cost', 'plan', 'quotes', 'commit'])
          delete l[k]
        for (const o of l.orders) {
          delete o.amount
          delete o.balance
        }
      }
      for (const d of j.deliveries) {
        delete d.amount
        delete d.balance
      }
    }
    for (const e of events) {
      delete e.detail
      if (!['deliver', 'submit'].includes(e.action)) delete e.sha
    }
  }
  return payload
}
