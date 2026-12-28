import { EquipmentCatalog } from './Equipment'
import React, { useState } from 'react'
import { ArrowUpRight, Truck, Plus, ArrowRight, ChevronRight } from 'lucide-react'
import { money, date, Avatar, Empty, tag } from './ui'
import { impact } from './workshop'
import { cash, types, sum } from './domain'
export function Inventory({ ctx }) {
  const { s, can, start, open } = ctx
  const [query, search] = useState(''),
    [filter, pick] = useState('libres')
  const [equipment, showEquipment] = useState(false)
  const all = s.stock.map((v) => ({
    ...v,
    state: v.returned ? 'Devueltas' : v.delivery ? 'Entregadas' : v.line ? 'Asignadas' : 'Libres',
    job: s.jobs.find((j) => j.lines.some((l) => l.id === v.line)),
  }))
  const rows = all.filter(
    (v) =>
      (filter === 'todas' || v.state.toLowerCase() === filter) &&
      [v.vin, types[v.sku], v.job?.title, v.location].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <div className="top">
        <h1>Inventario</h1>
        {equipment
          ? can('newProduct') && (
              <button className="primary" onClick={() => start('newProduct')}>
                <Plus />
                Nuevo artículo
              </button>
            )
          : can('stock') && (
              <button className="primary" onClick={() => start('stock')}>
                <Plus />
                Ingresar unidades
              </button>
            )}
      </div>
      <div className="switch eqNav">
        <button className={!equipment ? 'on' : ''} onClick={() => showEquipment(false)}>
          Vehículos
        </button>
        <button className={equipment ? 'on' : ''} onClick={() => showEquipment(true)}>
          Equipo
        </button>
      </div>
      {equipment ? (
        <EquipmentCatalog ctx={ctx} catalog={s.catalog} />
      ) : (
        <>
          <div className="toolbar wrap">
            <div className="switch">
              {['Libres', 'Asignadas', 'Entregadas', 'Devueltas', 'Todas'].map((x) => (
                <button
                  key={x}
                  onClick={() => pick(x.toLowerCase())}
                  className={filter === x.toLowerCase() ? 'on' : ''}
                >
                  {x} {x === 'Todas' ? all.length : all.filter((v) => v.state === x).length}
                </button>
              ))}
            </div>
            <label className="search">
              <input
                placeholder="VIN, ubicación o clase"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <div className="sheet">
            {!rows.length && <Empty />}
            {rows.map((v) => {
              const jobs = s.jobs
                .filter((j) => j.award && j.lines.some((l) => l.sku === v.sku && l.spec === v.spec && l.need))
                .sort((a, b) => a.due.localeCompare(b.due))
              return (
                <div className="item" key={v.id}>
                  <Truck size={20} />
                  <div>
                    <b>
                      {v.vin} · {types[v.sku]}
                    </b>
                    <small>
                      {v.location} · {v.spec} · {v.state}
                      {v.returned ? ' · ' + v.returned : ''}
                    </small>
                  </div>
                  {v.job ? (
                    <button className="link" onClick={() => open(v.job, 'Taller y entrega')}>
                      {v.job.title}
                      <ArrowUpRight size={14} />
                    </button>
                  ) : jobs.length ? (
                    <div className="right">
                      {jobs.map((j) => (
                        <button className="link" key={j.id} onClick={() => open(j, 'Suministro')}>
                          {tag(j)} · Necesita{' '}
                          {sum(
                            j.lines.filter((l) => l.sku === v.sku && l.spec === v.spec),
                            (l) => l.need,
                          )}{' '}
                          · {date(j.due)} <ArrowRight size={15} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <small>Sin demanda adjudicada</small>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
export function Agenda({ ctx, candidate }) {
  const { s, open, person } = ctx
  const [mine, toggle] = useState(false),
    [work, show] = useState(!!candidate)
  const jobs = s.jobs.filter((j) => j.phase < 4 && (!mine || j.owner === s.actor.id))
  const tasks = []
  for (const j of jobs) {
    const add = (label, day, tab, amount) => tasks.push({ j, label, day, tab, amount })
    if (!j.award) add('Evaluar propuesta', j.date, 'Suministro')
    else {
      if (j.need)
        add(
          j.free ? 'Reservar inventario' : j.gap ? 'Conseguir ofertas' : 'Revisar propuesta de compra',
          j.date,
          'Suministro',
        )
      for (const o of j.orders) if (o.left) add('Recibir ' + o.left + ' · ' + o.ref, o.arrival, 'Suministro')
      if (j.missing) {
        if (j.onHand > j.shipped + j.ready)
          add('Preparar ' + (j.onHand - j.shipped - j.ready) + ' unidades', j.date, 'Taller y entrega')
        if (!j.valid)
          add(
            j.docs.some((d) => !d.reviewer && d.expires >= s.today)
              ? 'Revisar expediente'
              : 'Completar expediente',
            j.due,
            'Taller y entrega',
          )
        if (j.ready) add('Entregar ' + j.ready + ' unidades', j.due, 'Taller y entrega')
      }
      if (s.money) {
        for (const d of j.deliveries)
          if (!d.invoice) add('Facturar acta ' + d.ref, d.issued, 'Finanzas', d.amount)
        for (const r of s.flows.filter((r) => r.job === j.id))
          add((r.incoming ? 'Cobrar ' : 'Verificar pago de ') + r.ref, r.expected, 'Finanzas', r.balance)
      }
    }
  }
  tasks.sort((a, b) => a.day.localeCompare(b.day))
  return (
    <>
      <div className="top">
        <div className="heading">
          <h1>Agenda</h1>
          <span className="badge">{tasks.length}</span>
        </div>
        <div className="switch">
          <button
            onClick={() => {
              show(false)
              toggle(false)
            }}
            className={!work && !mine ? 'on' : ''}
          >
            Equipo
          </button>
          <button
            onClick={() => {
              show(false)
              toggle(true)
            }}
            className={!work && mine ? 'on' : ''}
          >
            A mi cargo
          </button>
          {s.money && (
            <button onClick={() => show(true)} className={work ? 'on' : ''}>
              Taller
            </button>
          )}
        </div>
      </div>
      {work && s.money ? (
        <Workshop ctx={ctx} initial={candidate} />
      ) : (
        <div className="sheet">
          {!tasks.length && <Empty>Sin tareas pendientes.</Empty>}
          {tasks.map(({ j, label, day, amount, tab }, i) => (
            <button key={i} className="item" onClick={() => open(j, tab)}>
              <span className={'day ' + (day <= s.today ? 'hot' : '')}>
                {s.today === day ? 'Hoy' : date(day)}
              </span>
              <div>
                <b>{label}</b>
                <small>
                  {j.title} · {j.customer}
                </small>
              </div>
              {!!amount && <b>{money(amount)}</b>}
              <Avatar who={person(j.owner)} />
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
function Graph({ base, stress, opening, today }) {
  const ticks = [
    ...new Set([today, ...stress.flows.map((f) => f.date), ...base.flows.map((f) => f.date)]),
  ].sort()
  const data = [base, stress].map((s) => [
    opening,
    ...ticks.map((d) => s.flows.filter((f) => f.date <= d).at(-1)?.after ?? opening),
  ])
  const low = Math.min(0, ...data.flat()),
    high = Math.max(100, ...data.flat()),
    range = high - low
  const x = (i) => 20 + (810 * i) / ticks.length,
    y = (v) => 20 + (155 * (high - v)) / range
  return (
    <div className="graph">
      <svg viewBox="0 0 850 213" role="img" aria-label="Comparación de saldos al cierre de cada fecha">
        {[0, 0.25, 0.5, 0.75, 1].map((z) => (
          <path key={z} d={'M20 ' + (20 + 155 * z) + 'h810'} stroke="#e9edf5" />
        ))}
        <path d={'M20 ' + y(0) + 'h810'} stroke="#919eb9" strokeDasharray="5 4" />
        {data.map((serie, i) => (
          <g key={i} stroke={i ? '#e67b34' : '#365bea'} strokeWidth="3" fill="white">
            <path
              d={serie.map((v, z) => (z ? 'H' + x(z) + 'V' : 'M' + x(0) + ' ') + y(v)).join(' ')}
              fill="none"
              strokeDasharray={i ? '6 3' : ''}
            />
            {serie.map((v, z) => (
              <circle key={z} cx={x(z)} cy={y(v)} r="4">
                <title>
                  {z ? date(ticks[z - 1]) : 'Inicio'} · {money(v)}
                </title>
              </circle>
            ))}
          </g>
        ))}
        {['Inicio', ...ticks.map(date)].map(
          (v, z) =>
            z % Math.ceil(ticks.length / 9) === 0 && (
              <text x={x(z)} y="203" fontSize="12" fill="#6b7589" key={z} textAnchor="middle">
                {v}
              </text>
            ),
        )}
      </svg>
      <small>
        Azul · Base &nbsp; &nbsp; Naranja · Con demora &nbsp; &nbsp; Línea gris · Saldo cero. Saldos al
        cierre. El déficit incluye movimientos intradía.
      </small>
    </div>
  )
}
export function Treasury({ ctx }) {
  const { s, open, start, can } = ctx
  const [amt, edit] = useState('1000000'),
    [days, delay] = useState(14)
  const opening = Math.round(Number(amt) * 100),
    valid = Number.isSafeInteger(opening) && opening >= 0 && amt !== '' && opening < 1e12
  const base = cash(s.flows, valid ? opening : 0, 0),
    stress = cash(s.flows, valid ? opening : 0, days)
  return (
    <>
      <div className="top">
        <h1>Tesorería</h1>
        {can('scenario') && (
          <button
            className="primary"
            disabled={!valid}
            onClick={() => start('scenario', null, null, { opening: amt, delay: days })}
          >
            Guardar escenario
          </button>
        )}
      </div>
      <div className="sheet finance">
        <div className="pair">
          <label>
            Efectivo disponible hoy · MXN
            <input value={amt} type="number" min="0" step="0.01" onChange={(e) => edit(e.target.value)} />
          </label>
          <label>
            Demora adicional de cobro · {days} días
            <input type="range" min="0" max="90" value={days} onChange={(e) => delay(+e.target.value)} />
          </label>
        </div>
        {!valid && <div className="warn">Indica un saldo inicial válido.</div>}
        <div className="kv">
          {[
            [base.need, 'Déficit máximo base'],
            [stress.need, 'Con demora'],
            [stress.need - base.need, 'Capital adicional'],
            [stress.closing, 'Saldo al final'],
          ].map(([v, t]) => (
            <div key={t}>
              <small>{t}</small>
              <b>{money(v)}</b>
            </div>
          ))}
        </div>
        {s.flows.length ? (
          <Graph base={base} stress={stress} opening={valid ? opening : 0} today={s.today} />
        ) : (
          <Empty>No hay facturas u órdenes abiertas.</Empty>
        )}
        <p className="hint">
          Solo saldos documentados con IVA. El efectivo inicial ya incluye los movimientos registrados. Se usa
          la última promesa o el vencimiento. Los vencidos pasan a hoy y se descuentan pagos antes de
          acreditar cobros. Simulación interna sin efectos bancarios o fiscales.
        </p>
      </div>
      <div className="sheet">
        <h3>Calendario con demora</h3>
        {stress.flows.map((r) => (
          <button
            key={r.id}
            className="item"
            onClick={() =>
              open(
                s.jobs.find((j) => j.id === r.job),
                'Finanzas',
              )
            }
          >
            <span className="day">{date(r.date)}</span>
            <div>
              <b>{r.title}</b>
              <small>
                {r.ref} · Fecha original {date(r.expected)}
              </small>
            </div>
            <div className="right">
              <b>
                {r.incoming ? '+' : '−'} {money(r.balance)}
              </b>
              <small>Saldo {money(r.after)}</small>
            </div>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      <div className="sheet">
        <h3>Escenarios guardados</h3>
        {!s.trials.length && (
          <p className="hint">Guarda los supuestos para volver a comparar esta proyección.</p>
        )}
        {s.trials.map((r) => (
          <details key={r.id}>
            <summary>
              {r.label} · {date(r.params.today)} · Déficit de {money(r.result.base.need)} a{' '}
              {money(r.result.stress.need)}
            </summary>
            <small>
              Inicial {money(r.params.opening)} · {r.params.delay} días
            </small>
            <Graph {...r.result} {...r.params} />
          </details>
        ))}
      </div>
    </>
  )
}
function Workshop({ ctx, initial }) {
  const { s, can, start, open } = ctx
  const choices = s.jobs.filter((j) => j.phase === 0)
  const [slots, capacity] = useState(6),
    [id, choose] = useState(initial || '')
  const candidate = choices.some((j) => j.id === id) ? id : ''
  const rows = impact(s, slots, candidate),
    late = sum(rows, (r) => r.late),
    short = sum(rows, (r) => r.missing)
  const list = (results, extra) =>
    results.map((r) => (
      <button
        key={r.job}
        className="item"
        onClick={() =>
          open(
            s.jobs.find((j) => j.id === r.job),
            'Suministro',
          )
        }
      >
        <div>
          <b>
            {r.title}
            {extra === r.job ? ' · En evaluación' : ''}
          </b>
          <small>
            {r.total} por preparar · {r.assumed} con llegada estimada · {r.missing} sin proveedor
          </small>
          <small>
            Entrega pactada {date(r.due)}
            {r.previous ? ' · Salida base ' + date(r.previous) : ''}
          </small>
        </div>
        <div className="right">
          <b>{r.end ? 'Salida ' + date(r.end) : 'Sin fecha'}</b>
          <span className={'pill ' + (r.late || r.missing ? 'pwarn' : 'p3')}>
            {r.late ? r.late + ' fuera de plazo' : r.missing ? 'Falta suministro' : 'En plazo'}
          </span>
          {r.extraLate > 0 && <small className="due">+{r.extraLate} por aceptar el nuevo lote</small>}
        </div>
        <ChevronRight size={16} />
      </button>
    ))
  return (
    <>
      <div className="sheet finance">
        <div className="between">
          <h3>Capacidad del taller</h3>
          {can('workshop') && (
            <button
              className="primary"
              onClick={() => start('workshop', null, null, { candidate, bays: slots })}
            >
              Guardar comparación
            </button>
          )}
        </div>
        <div className="pair">
          <label>
            Propuesta que se incorporaría
            <select value={candidate} onChange={(e) => choose(e.target.value)}>
              <option value="">Solo operaciones adjudicadas</option>
              {choices.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Puestos simultáneos · {slots}
            <input type="range" value={slots} min="1" max="50" onChange={(e) => capacity(+e.target.value)} />
          </label>
        </div>
        <div className="kv">
          <div>
            <small>Por preparar</small>
            <b>{sum(rows, (r) => r.total)}</b>
          </div>
          <div>
            <small>Sin proveedor</small>
            <b>{short}</b>
          </div>
          <div>
            <small>Fuera de plazo</small>
            <b>{late}</b>
          </div>
          <div>
            <small>Retrasos adicionales en otros lotes</small>
            <b>{sum(rows, (r) => Math.max(0, r.extraLate))}</b>
          </div>
        </div>
        <p className="hint">
          Cada puesto atiende un vehículo durante los días naturales indicados en su partida. Se prioriza la
          entrega más próxima entre las unidades disponibles. Los pedidos adjudicados tienen prioridad al
          distribuir existencias libres. Los vehículos sin oferta viable quedan sin fecha. Esta prueba no
          reserva capacidad ni autoriza compras.
        </p>
      </div>
      <div className="sheet">
        {rows.length ? list(rows, candidate) : <Empty>No hay unidades por programar.</Empty>}
      </div>
      {!!s.simulations.length && (
        <div className="sheet">
          <h3>Comparaciones conservadas</h3>
          {s.simulations.map((v) => (
            <details key={v.id}>
              <summary>
                {date(v.day)} · {v.bays} puestos ·{' '}
                {v.candidate ? s.jobs.find((j) => j.id === v.candidate)?.title : 'Solo adjudicadas'}
              </summary>
              {list(v.rows, v.candidate)}
            </details>
          ))}
        </div>
      )}
    </>
  )
}
