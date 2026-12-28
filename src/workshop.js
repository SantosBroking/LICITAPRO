import { add, optimize } from './domain.js'

// Non-preemptive earliest deadline among available vehicles, with one vehicle per bay.
// Allocate real commitments first when using stock. A bid is only a tentative arrival.
export function schedule(state, bays, candidate) {
  const pool = state.stock.filter((v) => !v.line && !v.returned)
  const jobs = state.jobs
    .filter((j) => j.award && j.missing)
    .sort((a, b) => a.due.localeCompare(b.due) || a.number - b.number)
  if (candidate) jobs.push(state.jobs.find((j) => j.id === candidate))
  const tasks = [],
    rows = []
  for (const j of jobs) {
    const row = {
      job: j.id,
      title: j.title,
      due: j.due,
      total: 0,
      assumed: 0,
      missing: 0,
      late: 0,
      end: null,
      start: null,
    }
    for (const l of j.lines) {
      const queue = (n, start, assumed = false) => {
        row.total += n
        if (assumed) row.assumed += n
        for (let i = 0; i < n; i++)
          tasks.push({ ready: start < state.today ? state.today : start, duration: l.prep, row })
      }
      queue(l.units.filter((v) => !v.ready).length, state.today)
      for (const o of l.orders) queue(o.left, o.arrival)
      let need = l.need
      for (let i = pool.length - 1; i >= 0 && need; i--)
        if (pool[i].sku === l.sku && pool[i].spec === l.spec) {
          pool.splice(i, 1)
          need--
          queue(1, state.today, true)
        }
      const plan = optimize(
        l.quotes.filter((q) => !q.issue),
        need,
      )
      for (const item of plan.take) queue(item.qty, l.quotes.find((q) => q.id === item.id).arrival, true)
      row.missing += need - plan.qty
    }
    if (row.total || row.missing) rows.push(row)
  }
  tasks.sort((a, b) => a.row.due.localeCompare(b.row.due) || a.ready.localeCompare(b.ready))
  const free = Array(bays).fill(state.today)
  while (tasks.length) {
    const day = free.slice().sort()[0],
      bay = free.indexOf(day)
    let index = tasks.findIndex((t) => t.ready <= day)
    if (index < 0) index = tasks.reduce((best, t, i) => (t.ready < tasks[best].ready ? i : best), 0)
    const [{ ready, duration, row }] = tasks.splice(index, 1)
    const start = day < ready ? ready : day,
      end = add(start, duration)
    free[bay] = end
    if (!row.start || start < row.start) row.start = start
    if (!row.end || end > row.end) row.end = end
    if (end > row.due) row.late++
  }
  return rows
}
export function impact(state, bays, candidate) {
  const baseline = schedule(state, bays)
  const after = candidate ? schedule(state, bays, candidate) : baseline
  return after.map((r) => {
    const before = baseline.find((b) => b.job === r.job)
    return { ...r, previous: before?.end, extraLate: before ? r.late - before.late : 0 }
  })
}
