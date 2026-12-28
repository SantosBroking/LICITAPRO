import { description, modes } from './pricing'
import React from 'react'
import { ArrowRight, Truck, Download, Check } from 'lucide-react'
import { Status, Events, Step, Empty, money, date, tag } from './ui'
import Vehicle from './Vehicle'
const tabs = ['Resumen', 'Suministro', 'Taller y entrega', 'Finanzas', 'Actividad']
function Box({ children, title, button }) {
  return (
    <section className="box">
      <div className="between">
        <h3>{title}</h3>
        {button}
      </div>
      {children}
    </section>
  )
}
export default function Detail({ j, tab, ctx }) {
  const { s, can, start, open, person, download } = ctx
  const goto = (t) => open(j, t)
  const active = tabs.includes(tab) && (s.money || tab !== 'Finanzas') ? tab : tabs[0]
  const button = (k, t, l, r, style = 'secondary') =>
    can(k) && !j.rejected ? (
      <button className={style} onClick={() => start(k, j, l, r)}>
        {t}
      </button>
    ) : null
  const pdf = (id) => {
    const e = s.events.find((v) => v.id === id)
    return e?.sha ? (
      <button className="link" onClick={() => download(e)}>
        <Download size={14} />
        PDF
      </button>
    ) : null
  }
  const jump = (n, t = 'Abrir') => (
    <button className="link" onClick={() => goto(tabs[n])}>
      {t}
      <ArrowRight size={14} />
    </button>
  )
  const equipment = (l) =>
    !!l.equipment?.length && (
      <small>Equipo por unidad · {l.equipment.map((e) => e.qty + ' × ' + e.name).join(', ')}</small>
    )
  const owner = person(j.owner)
  const next = j.phase === 1 ? 1 : j.phase === 2 || j.missing ? 2 : 3
  const quick = () =>
    !j.award
      ? button('award', 'Registrar fallo', null, null, 'primary')
      : next !== 3 || s.money
        ? jump(next, 'Ir a ' + tabs[next].toLowerCase())
        : null
  const overview = (
    <>
      <div className="scene">
        <Vehicle type={j.lines[0].sku} />
        <div>
          <span className="eyebrow">Siguiente paso</span>
          <h3>{j.next}</h3>
          {j.phase < 4 && quick()}
        </div>
      </div>
      <div className="kv">
        <div>
          <small>Responsable</small>
          <b>{owner?.name}</b>
          {button('assign', 'Cambiar', null, null, 'link')}
        </div>
        <div>
          <small>Entrega prevista</small>
          <b>
            {date(j.due)} · {j.due.slice(0, 4)}
          </b>
          {!!j.missing && button('reschedule', 'Reprogramar', null, null, 'link')}
        </div>
        <div>
          <small>Entregadas</small>
          <b>
            {j.shipped} de {j.qty}
          </b>
        </div>
        {s.money && (
          <div>
            <small>Venta con IVA</small>
            <b>{money(j.sale)}</b>
          </div>
        )}
      </div>
      <Box
        title="Partidas"
        button={
          j.phase === 0 && can('revise')
            ? button('revise', 'Editar partidas', null, null, 'tinted')
            : jump(1, 'Analizar suministro')
        }
      >
        {j.sheet && (
          <div>
            <b>{j.sheet.folio}</b>
            <small>
              {[j.sheet.agency, j.sheet.recipient, j.sheet.seller, j.sheet.email].filter(Boolean).join(' · ')}
            </small>
          </div>
        )}
        {j.lines.map((l) => (
          <article className="item" key={l.id}>
            <Truck size={19} />
            <div>
              <b>{description(l)}</b>
              <small>
                <b>
                  {l.qty} uds. · {[l.year, l.color, l.spec].filter(Boolean).join(' · ')}
                </b>{' '}
                · {l.prep} días de preparación · Llegada límite {date(l.latest)}
              </small>
              {equipment(l)}
              {s.money && l.calculation && (
                <small>
                  {modes[j.sheet.lines[l.slot - 1].mode]} · {money(l.price)} por unidad
                </small>
              )}
            </div>
            {s.money && (
              <div className="right">
                <b>{money(l.sale_total)}</b>
                <small>{money(l.calculation?.budget ?? l.cost * l.qty)} previstos</small>
              </div>
            )}
          </article>
        ))}
        {s.money && (
          <p className="hint">
            Diferencia entre venta y costo previsto de {money(j.sale - j.budget)} con IVA. No incluye otros
            gastos o impuestos.
          </p>
        )}
        {s.money && j.phase === 0 && (
          <button className="tinted" onClick={() => ctx.simulate(j)}>
            Probar carga del taller <ArrowRight />
          </button>
        )}
      </Box>
      {j.rejected ? (
        <div className="warn">Descartada · {j.rejected}</div>
      ) : (
        <Box title="Recorrido">
          <Step
            done={j.award}
            action={
              j.award
                ? pdf(s.events.find((e) => e.job === j.id && e.action === 'award')?.id)
                : button('reject', 'Descartar', null, null, 'danger')
            }
          >
            {j.award ? 'Fallo ' + j.award : 'Decisión de participación'}
            <small>
              {j.award ? 'Adjudicación documentada' : 'Compara disponibilidad y precios antes del fallo.'}
            </small>
          </Step>
          <Step done={!j.need && !j.inbound} action={jump(1)}>
            Cobertura de la demanda
            <small>
              {j.onHand} asignadas · {j.inbound} pendientes de recibir · {j.need} sin cubrir
            </small>
          </Step>
          <Step done={!j.missing || (j.valid && j.ready === j.missing)} action={jump(2)}>
            Preparación y expediente
            <small>
              {j.ready} listas para entregar · {j.valid ? 'Expediente vigente' : 'Expediente pendiente'}
            </small>
          </Step>
          <Step done={!j.missing} action={jump(2)}>
            Entrega al cliente
            <small>
              {j.shipped} de {j.qty} unidades entregadas
            </small>
          </Step>
          {s.money && (
            <Step done={j.phase === 4} action={jump(3)}>
              Conciliación
              <small>
                {money(j.receivable)} por facturar o cobrar · {money(j.payable)} por pagar
              </small>
            </Step>
          )}
        </Box>
      )}
    </>
  )
  const sourcing = j.lines.map((l) => {
    const full = (l.quotes || [])
      .filter((q) => !q.issue && q.qty >= l.plan?.qty)
      .map((q) => q.cost * l.plan.qty + q.freight)
    const saving = full.length && l.plan?.qty ? Math.min(...full) - l.plan.cost : 0
    return (
      <Box
        key={l.id}
        title={description(l) + ' · ' + l.qty + ' uds. · ' + l.spec}
        button={l.need > 0 && button('quote', 'Agregar cotización', l)}
      >
        <div className="kv compact">
          {[
            [l.onHand, 'Asignadas'],
            [l.inbound, 'En camino'],
            [l.need, 'Por cubrir'],
            [l.free, 'Disponibles'],
          ].map(([n, t]) => (
            <div key={t}>
              <small>{t}</small>
              <b>{n}</b>
            </div>
          ))}
        </div>
        {l.free > 0 && (
          <div className="notice between">
            <span>
              {l.free} unidades de patio pueden cubrir esta partida.
              {!j.award && ' La reserva se habilita con el fallo.'}
            </span>
            {j.award && button('hold', 'Reservar', l, null, 'primary')}
          </div>
        )}
        {s.money && l.need > 0 && (
          <>
            <div className="analysis">
              <div className="between">
                <b>Combinación de menor costo</b>
                <b>{money(l.plan.cost)}</b>
              </div>
              <small>
                Tras usar {l.free} de patio · Límite de llegada {date(l.latest)} · Flete incluido
              </small>
              {l.plan.take.map((p) => (
                <div key={p.id} className="mix">
                  <Check size={14} />
                  {p.qty} × {l.quotes.find((q) => q.id === p.id)?.supplier}
                </div>
              ))}
              {saving > 0 && (
                <p>Ahorro de {money(saving)} frente al proveedor único más económico para esa cantidad.</p>
              )}
              {l.gap > 0 && (
                <div className="warn">
                  Quedan {l.gap} sin oferta viable. Revisa la fecha o solicita más cotizaciones.
                </div>
              )}
              {l.plan.qty === 0 && l.gap === 0 && <p>Las existencias disponibles cubren la necesidad.</p>}
              <small>
                La recomendación prioriza cobertura y luego costo. Solo una orden firmada por oferta.
              </small>
            </div>
            {!j.award && (
              <p className="hint">Para reservar o vincular órdenes, registra el fallo desde Resumen.</p>
            )}
          </>
        )}
        {s.money &&
          l.quotes.map((r) => {
            const n = l.plan.take.find((x) => x.id === r.id)?.qty
            const max = Math.min(l.need, r.qty)
            return (
              <article className="item" key={r.id}>
                <div>
                  <b>{r.supplier}</b>
                  <small>
                    Hasta {r.qty} uds. a {money(r.cost)} + {money(r.freight)} de flete
                  </small>
                  <small>
                    Llega {date(r.arrival)} · Vigente al {date(r.valid)}
                  </small>
                </div>
                <div className="right">
                  {r.issue ? (
                    <span className="pill">{r.issue}</span>
                  ) : n ? (
                    <span className="pill p3">Sugeridas · {n}</span>
                  ) : null}
                  {j.award &&
                    !r.issue &&
                    max > 0 &&
                    !l.free &&
                    button('buy', 'Vincular orden', l, { ...r, qty: n || max, max })}
                </div>
              </article>
            )
          })}
        {l.orders.map((o) => (
          <article key={o.id} className="item">
            <div>
              <b>
                OC {o.ref} · {o.supplier}
              </b>
              <small>
                {o.left} de {o.qty} pendientes · {date(o.arrival)}
              </small>
              {pdf(o.id)}
            </div>
            {o.left > 0 ? (
              button('receive', 'Recibir', l, o, 'primary')
            ) : (
              <span className="pill p3">Recibida</span>
            )}
          </article>
        ))}
        {l.units.some((u) => !u.delivery && !u.purchase) && button('release', 'Liberar reserva', l)}
        {l.units.some((u) => !u.delivery && u.purchase) && button('return', 'Devolver al proveedor', l)}
      </Box>
    )
  })
  const workshop = !j.award ? (
    <Empty>El taller se habilita con la adjudicación.</Empty>
  ) : (
    <>
      {j.lines.map((l) => (
        <Box
          key={l.id}
          title={description(l)}
          button={l.units.some((v) => !v.ready) && button('prepare', 'Confirmar preparación', l)}
        >
          {equipment(l)}
          {!l.units.length && <p>Sin unidades asignadas. {jump(1, 'Ir a suministro')}</p>}
          {l.units.map((v) => (
            <article className="item" key={v.id}>
              <div>
                <b>{v.vin}</b>
                <small>
                  {v.location} · {v.purchase ? 'Compra' : 'Patio'}
                </small>
              </div>
              <span className={'pill p' + (v.ready ? 3 : 2)}>
                {v.delivery ? 'Entregada' : v.ready ? 'Lista' : 'Sin preparar'}
              </span>
            </article>
          ))}
        </Box>
      ))}
      <Box title="Expediente de entrega" button={button('submit', 'Cargar PDF')}>
        <p className="hint">
          Una persona distinta de quien presenta el expediente debe validarlo. Se conservan las versiones
          anteriores.
        </p>
        {j.docs.map((doc) => (
          <div className="item" key={doc.id}>
            <div>
              <b>{doc.label}</b>
              <small>
                {person(doc.author)?.name} · Vigencia al {date(doc.expires)}
              </small>
              <small>
                {doc.expires < s.today
                  ? 'Vencido'
                  : doc.reviewer
                    ? (doc.verdict ? 'Aceptado' : 'Rechazado') +
                      ' por ' +
                      person(doc.reviewer)?.name +
                      ' · ' +
                      doc.note
                    : 'Pendiente de revisión'}
              </small>
              {pdf(doc.id)}
            </div>
            {doc.author !== s.actor.id &&
              !doc.reviewer &&
              doc.expires >= s.today &&
              button('review', 'Revisar', null, doc)}
          </div>
        ))}
      </Box>
      <Box
        title="Actas de entrega"
        button={j.valid && j.ready > 0 && button('deliver', 'Registrar entrega', null, null, 'primary')}
      >
        <p>
          {!j.missing
            ? 'Todas las unidades fueron entregadas.'
            : !j.valid
              ? 'Falta validar el expediente vigente.'
              : !j.ready
                ? 'Faltan unidades preparadas.'
                : j.ready + ' unidades disponibles para entrega.'}
        </p>
        {j.deliveries.map((d) => (
          <article className="item" key={d.id}>
            <div>
              <b>{d.ref}</b>
              <small>
                {j.lines
                  .flatMap((l) => l.units)
                  .filter((v) => v.delivery === d.id)
                  .map((v) => v.vin)
                  .join(' · ')}
              </small>
            </div>
            {pdf(d.id)}
          </article>
        ))}
      </Box>
    </>
  )
  const finance = s.money && (
    <>
      <div className="kv">
        <div>
          <small>Presupuesto</small>
          <b>{money(j.budget)}</b>
        </div>
        <div>
          <small>En órdenes</small>
          <b>{money(j.commit)}</b>
        </div>
        <div>
          <small>Por pagar</small>
          <b>{money(j.payable)}</b>
        </div>
        <div>
          <small>Actas sin liquidar</small>
          <b>{money(j.receivable)}</b>
        </div>
      </div>
      <Box title="Facturación y cobranza">
        {!j.deliveries.length && (
          <p>El acta de entrega determina las unidades y el importe que se puede facturar.</p>
        )}
        {j.deliveries.map((d) => (
          <article className="item" key={d.id}>
            <div>
              <b>
                {d.invoice ? 'Factura ' + d.invoice : 'Acta ' + d.ref} · {money(d.amount)}
              </b>
              <small>
                {d.invoice ? 'Saldo ' + money(d.balance) + ' · Vence ' + date(d.due) : 'Pendiente de factura'}
              </small>
              {d.promise && <small>Promesa de cobro · {date(d.promise)}</small>}
              {d.invoice &&
                pdf(s.events.find((e) => e.action === 'invoice' && e.detail?.delivery === d.id)?.id)}
            </div>
            <div className="right">
              {!d.invoice ? (
                button('invoice', 'Registrar factura', null, d)
              ) : d.balance > 0 ? (
                <>
                  {button('settle', 'Registrar cobro', null, d, 'primary')}
                  {button('promise', 'Nueva promesa', null, d)}
                </>
              ) : (
                <span className="pill p3">Cobrada</span>
              )}
            </div>
          </article>
        ))}
      </Box>
      <Box title="Obligaciones con proveedores">
        {!j.orders.length && <p>No hay órdenes vinculadas.</p>}
        {j.orders.map((o) => (
          <article className="item" key={o.id}>
            <div>
              <b>
                {o.ref} · {money(o.amount)}
              </b>
              <small>
                Saldo {money(o.balance)} · Vence {date(o.due)}
              </small>
            </div>
            {o.balance > 0 ? (
              button('settle', 'Registrar pago', null, o)
            ) : (
              <span className="pill p3">Pagada</span>
            )}
          </article>
        ))}
      </Box>
      {!!j.entries.length && (
        <Box title="Movimientos">
          {j.entries.map((e) => (
            <article key={e.id} className="item">
              <div>
                <b>
                  {e.ref} · {money(e.amount)}
                </b>
                <small>
                  {date(e.posted)} ·{' '}
                  {e.reversed
                    ? 'Corregido · ' + e.reversed
                    : j.orders.some((o) => o.id === e.target)
                      ? 'Pago'
                      : 'Cobro'}
                </small>
              </div>
              {!e.reversed && button('reverse', 'Corregir', null, e)}
            </article>
          ))}
        </Box>
      )}
    </>
  )
  return (
    <>
      <div className="drawerhead">
        <span className="eyebrow">
          {tag(j)} · {s.org}
        </span>
        <h2>{j.title}</h2>
        <div className="actions">
          <Status j={j} />
          <span>{j.customer}</span>
        </div>
      </div>
      <div className="tabs">
        {tabs
          .filter((t) => s.money || t !== 'Finanzas')
          .map((t) => (
            <button key={t} onClick={() => goto(t)} className={active === t ? 'current' : ''}>
              {t}
            </button>
          ))}
      </div>
      <div className="content" key={active}>
        {[overview, sourcing, workshop, finance, <Events key="ev" ctx={ctx} j={j} />][tabs.indexOf(active)]}
        <small>
          Base de prueba · {s.actor.name} · Revisión {s.rev}
        </small>
      </div>
    </>
  )
}
