import React, { useState } from 'react'
import { Plus, Trash2, Paperclip, Check } from 'lucide-react'
import { add, types } from './domain'
import { money } from './ui'
const titles = {
  workshop: 'Guardar carga del taller',
  create: 'Nueva operación',
  assign: 'Asignar responsable',
  reschedule: 'Revisar fecha de entrega',
  reject: 'Descartar operación',
  award: 'Registrar adjudicación',
  quote: 'Agregar cotización',
  buy: 'Vincular orden firmada',
  hold: 'Reservar existencias',
  stock: 'Ingresar unidades',
  release: 'Liberar reserva',
  receive: 'Recibir unidades',
  return: 'Devolver al proveedor',
  prepare: 'Confirmar preparación',
  submit: 'Presentar expediente',
  review: 'Revisar expediente',
  deliver: 'Registrar entrega',
  invoice: 'Registrar factura',
  promise: 'Registrar promesa',
  settle: 'Registrar movimiento',
  reverse: 'Corregir movimiento',
  scenario: 'Guardar escenario',
}
function Field({ name, label, init, kind = 'text', opts, min, max, placeholder, readOnly, onChange }) {
  const props = { name, defaultValue: init, required: true, placeholder, readOnly, onChange }
  return (
    <label>
      {label}
      {opts ? (
        <select {...props}>
          {opts.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      ) : kind === 'area' ? (
        <textarea {...props} rows={3} maxLength={4000} />
      ) : (
        <input
          {...props}
          type={kind === 'mx' ? 'number' : kind}
          step={kind === 'mx' ? '.01' : undefined}
          min={min}
          max={max}
          maxLength={kind === 'text' ? 100 : undefined}
        />
      )}
    </label>
  )
}
const readFile = (f) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result.split(',')[1])
    r.onerror = () => reject(Error('No se pudo leer el archivo.'))
    r.readAsDataURL(f)
  })
export default function Editor({ ctx, f, save, close }) {
  const { s, refresh } = ctx,
    { k, j, line: l, extra: r } = f,
    t = s.today
  const [lines, setLines] = useState([0]),
    [demo, sample] = useState(false),
    [err, error] = useState(''),
    [busy, wait] = useState(false),
    [n, count] = useState(r.qty || 1)
  const hasFile = ['award', 'buy', 'submit', 'deliver', 'invoice'].includes(k)
  const owner = (
    <Field
      name="owner"
      label="Responsable"
      init={j?.owner || s.actor.id}
      opts={s.people.map((p) => [p.id, p.name])}
    />
  )
  const reason = (
    <Field
      name="reason"
      label={
        k === 'prepare'
          ? 'Inspección realizada'
          : k === 'review'
            ? 'Fundamento de la revisión'
            : 'Motivo o respaldo'
      }
    />
  )
  const due = (
    <Field
      name="due"
      label={k === 'buy' ? 'Fecha de pago' : 'Entrega comprometida'}
      kind="date"
      min={t}
      init={k === 'buy' ? add(t, 10) : j?.due || add(t, 30)}
    />
  )
  const ref = (text) => <Field name="ref" label={text} placeholder="Referencia única" />
  const sku = (name, i = 0) => (
    <Field name={name} label="Clase de vehículo" init={Object.keys(types)[i]} opts={Object.entries(types)} />
  )
  const select = (rows) => (
    <div className="units">
      <b>Selecciona los VIN</b>
      {rows.map((v, i) => (
        <label key={v.id} className="check">
          <input
            type="checkbox"
            name="units"
            value={v.id}
            defaultChecked={k === 'hold' ? i < l.need : ['prepare', 'deliver'].includes(k)}
          />
          {v.vin}
          <small>
            {types[v.sku]} · {v.location}
          </small>
        </label>
      ))}
    </div>
  )
  const inputs = () => {
    switch (k) {
      case 'create':
        return (
          <>
            <Field name="title" label="Nombre de la operación" placeholder="Ej. Renovación de flotilla" />
            <div className="pair">
              <Field name="customer" label="Cliente" placeholder="Razón social" />
              {owner}
            </div>
            <div className="pair">
              {due}
              <Field name="terms" kind="number" label="Días de crédito" min={0} max={365} init={30} />
            </div>
            <div>
              <b>Partidas</b>
              <small>MXN con IVA por vehículo. Usa una partida por clase.</small>
            </div>
            {lines.map((i, z) => (
              <div className="linebox" key={i}>
                <div className="pair">
                  {sku('sku-' + i, z)}
                  <Field name={'qty-' + i} label="Unidades" kind="number" init={1} min={1} max={150} />
                  {lines.length > 1 && (
                    <button
                      aria-label="Quitar partida"
                      type="button"
                      className="soft"
                      onClick={() => setLines(lines.filter((v) => v !== i))}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                <Field name={'spec-' + i} label="Ficha técnica compatible" init="BASE" />
                <div className="pair">
                  <Field name={'cost-' + i} label="Costo previsto" kind="mx" min=".01" />
                  <Field name={'price-' + i} label="Venta" kind="mx" min=".01" />
                  <Field name={'prep-' + i} label="Días en taller" kind="number" init={2} min={0} max={90} />
                </div>
              </div>
            ))}
            {lines.length < 8 && (
              <button className="link" type="button" onClick={() => setLines([...lines, lines.at(-1) + 1])}>
                <Plus size={16} />
                Añadir partida
              </button>
            )}
          </>
        )
      case 'assign':
        return (
          <>
            {owner}
            {reason}
          </>
        )
      case 'reschedule':
        return (
          <>
            {due}
            {reason}
          </>
        )
      case 'reject':
        return (
          <>
            {reason}
            <small>La propuesta queda en el archivo de operaciones. Se conserva su historial.</small>
          </>
        )
      case 'award':
        return (
          <>
            {ref('Referencia del fallo recibido')}
            <p>
              Registrarás una decisión externa sobre {j.qty} unidades por {money(j.sale)}. Las condiciones se
              conservan. Las compras y reservas requieren una acción posterior.
            </p>
          </>
        )
      case 'quote':
        return (
          <>
            <Field name="supplier" label="Proveedor" />
            <div className="pair">
              <Field name="qty" label="Unidades ofertadas" kind="number" min={1} max={150} init={l.need} />
              <Field name="cost" label="Precio unitario con IVA" kind="mx" min=".01" init={l.cost / 100} />
            </div>
            <Field name="freight" label="Flete por orden con IVA" kind="mx" min={0} init={0} />
            <div className="pair">
              <Field name="arrival" label="Llegada al taller" kind="date" min={t} init={t} />
              <Field name="valid" label="Vigente hasta" kind="date" min={t} init={add(t, 7)} />
            </div>
          </>
        )
      case 'buy':
        return (
          <>
            <b>
              {r.supplier} · {money(r.cost)} por unidad
            </b>
            {ref('Folio de la orden firmada')}
            <div className="pair">
              <Field
                name="qty"
                label="Unidades"
                init={r.qty}
                kind="number"
                min={1}
                max={r.max}
                onChange={(e) => count(e.target.value)}
              />
              {due}
            </div>
            <div className="info">
              Total con flete de {money(r.freight)} · <b>{money(r.cost * n + r.freight)}</b>
              <br />
              Diferencia frente al presupuesto · {money((r.cost - l.cost) * n + r.freight)}
            </div>
            {reason}
            <small>
              Usa el folio de una OC ya firmada. Cada oferta se utiliza una sola vez. Aquí no se emite ni
              envía la orden.
            </small>
          </>
        )
      case 'stock':
      case 'receive':
        return (
          <>
            {k === 'stock' ? (
              <>
                {sku('sku')}
                <Field name="spec" label="Ficha técnica compatible" init="BASE" />
              </>
            ) : (
              <p>
                {r.ref} · Quedan {r.left} por recibir
              </p>
            )}
            <Field
              name="vins"
              kind="area"
              label="VIN separados por espacios, comas o saltos de línea"
              placeholder="TEST001, TEST002"
            />
            <div className="pair">
              <Field name="location" label="Ubicación" init="Patio Norte" />
              {ref('Comprobante')}
            </div>
            <small>Se comprueban todos los identificadores antes de confirmar el ingreso.</small>
          </>
        )
      case 'hold':
        return (
          <>
            <p>Hasta {l.need} para esta partida. La reserva retira las unidades de las demás propuestas.</p>
            {select(l.available)}
          </>
        )
      case 'release':
      case 'return':
      case 'prepare':
        return (
          <>
            {select(
              l.units.filter(
                (v) =>
                  !v.delivery && (k === 'prepare' ? !v.ready : k === 'return' ? v.purchase : !v.purchase),
              ),
            )}
            {reason}
          </>
        )
      case 'submit':
        return (
          <>
            <Field name="label" label="Nombre de la evidencia" init="Expediente de entrega" />
            <Field name="expires" label="Válido hasta" kind="date" min={t} init={add(t, 90)} />
            <small>La revisión deberá hacerla otra persona con facultades.</small>
          </>
        )
      case 'review':
        return (
          <>
            <b>{r.label}</b>
            <Field
              name="result"
              label="Revisión manual"
              opts={[
                ['', 'Selecciona el resultado'],
                ['yes', 'Aceptar expediente'],
                ['no', 'Rechazar expediente'],
              ]}
            />
            {reason}
          </>
        )
      case 'deliver':
        return (
          <>
            {ref('Folio del acta')}
            {select(j.lines.flatMap((l) => l.units).filter((v) => v.ready && !v.delivery))}
            <small>El sistema calcula el importe del acta a partir de los VIN seleccionados.</small>
          </>
        )
      case 'invoice':
        return (
          <>
            <p>
              Acta {r.ref} · {money(r.amount)} · {j.terms} días de crédito
            </p>
            {ref('Folio de la factura emitida hoy')}
          </>
        )
      case 'promise':
        return (
          <>
            <b>
              {r.invoice} · {money(r.balance)} pendientes
            </b>
            <Field name="date" label="Nuevo compromiso del cliente" kind="date" min={t} init={add(t, 5)} />
            {reason}
          </>
        )
      case 'settle':
        return (
          <>
            <p>
              {r.invoice ? 'Cobro de factura' : 'Pago a proveedor'} · {r.invoice || r.ref}
            </p>
            {ref('Referencia bancaria')}
            <Field
              name="amount"
              label="Importe confirmado en MXN"
              kind="mx"
              min=".01"
              max={r.balance / 100}
              init={r.balance / 100}
            />
            <small>
              Registra únicamente movimientos realizados fuera del sistema. No se transfiere dinero.
            </small>
          </>
        )
      case 'reverse':
        return (
          <>
            <p>El movimiento original se conserva y vuelve a abrirse el saldo por {money(r.amount)}.</p>
            {reason}
          </>
        )
      case 'workshop':
        return (
          <>
            <Field name="bays" label="Puestos de preparación" kind="number" init={r.bays} min={1} max={50} />
            <input type="hidden" name="candidate" value={r.candidate} />
            <p>
              {r.candidate ? s.jobs.find((j) => j.id === r.candidate)?.title : 'Solo adjudicadas'} · Se
              conservará esta comparación sin bloquear recursos ni registrar fallos.
            </p>
          </>
        )
      case 'scenario':
        return (
          <>
            <Field name="label" label="Nombre de la simulación" init={'Demora de ' + r.delay + ' días'} />
            <div className="pair">
              <Field name="opening" label="Disponible hoy" kind="mx" init={r.opening} min={0} />
              <Field name="delay" label="Días adicionales" kind="number" min={0} max={365} init={r.delay} />
            </div>
          </>
        )
    }
  }
  const submit = async (e) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget),
      x = Object.fromEntries(data)
    delete x.pdf
    if (l) x.line = l.id
    if (k === 'create') {
      x.lines = lines.map((i) =>
        Object.fromEntries(
          ['sku', 'qty', 'cost', 'price', 'prep', 'spec'].map((key) => {
            const v = x[key + '-' + i]
            delete x[key + '-' + i]
            return [key, v]
          }),
        ),
      )
    }
    if (['deliver', 'hold', 'prepare', 'return', 'release'].includes(k)) x.units = data.getAll('units')
    const field = {
      buy: 'quote',
      receive: 'order',
      review: 'doc',
      invoice: 'delivery',
      promise: 'delivery',
      settle: 'target',
      reverse: 'entry',
    }[k]
    if (field) x[field] = r.id
    wait(true)
    error('')
    try {
      const file = data.get('pdf')
      if (file?.size > 2097152) throw Error('Usa un PDF de hasta 2 MB.')
      await save(x, hasFile ? (demo ? { useSample: true } : { pdf: await readFile(file) }) : {})
    } catch (e) {
      error(e.message || 'No se pudo guardar.')
      wait(false)
    }
  }
  return (
    <form onSubmit={submit} className="editor">
      <div>
        <span className="eyebrow">
          {s.org} · {l ? types[l.sku] : j?.title || 'Laboratorio'}
        </span>
        <h2>{titles[k]}</h2>
      </div>
      {inputs()}
      {hasFile && (
        <div className="upload">
          <label>
            <span>
              <Paperclip size={15} /> PDF de respaldo · hasta 2 MB
            </span>
            {!demo && <input type="file" name="pdf" accept="application/pdf" required />}
          </label>
          <label className="check">
            <input type="checkbox" checked={demo} onChange={(e) => sample(e.target.checked)} />
            Usar PDF ficticio generado para esta prueba
          </label>
        </div>
      )}
      <small>Entorno aislado · Usa solo datos y documentos ficticios.</small>
      {err && (
        <div role="alert" className="warn">
          {err}{' '}
          {err.includes('Actualiza') && (
            <button type="button" onClick={refresh}>
              Actualizar
            </button>
          )}
        </div>
      )}
      <div className="end">
        <button type="button" className="secondary" onClick={close}>
          Cancelar
        </button>
        <button disabled={busy} className="primary" type="submit">
          <Check size={16} />
          {busy
            ? 'Guardando…'
            : k === 'create'
              ? 'Crear operación'
              : k === 'scenario'
                ? 'Guardar escenario'
                : 'Confirmar registro'}
        </button>
      </div>
    </form>
  )
}
