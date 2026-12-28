import React, { useState, useRef, useEffect } from 'react'
import {
  Check,
  ChevronRight,
  ChevronDown,
  Copy,
  FileText,
  Plus,
  X,
  Trash2,
  Search,
  ArrowLeft,
  Settings2,
  LayoutGrid,
  CarFront,
  ChartColumn,
  PackagePlus,
  PencilLine,
} from 'lucide-react'
import { types, add, sum } from './domain'
import { money, tag } from './ui'
import { blank, initialSheet, validateLine, priceLine, normalizeSheet, titleOf, lineLimit } from './pricing'
import Vehicle from './Vehicle'
import { EquipmentCatalog, Shortages } from './Equipment'
import './partidas.css'

// Illustrative options only. No external catalog or live seller prices.
const sampleModels = [
  ['pickup', 'Pickup especial', 'Ford', 'Ranger', 'XL Doble cabina', 'RANGER-XL', 685000],
  ['patrol', 'Sedán patrulla', 'Nissan', 'Versa', 'Sense', 'VERSA-S', 368000],
  ['suv', 'SUV mando', 'Chevrolet', 'Tahoe', 'LS 4×4', 'TAHOE-LS', 1620000],
  ['van', 'Furgoneta', 'Toyota', 'Hiace', 'Pasajeros', 'HIACE-P', 990000],
  ['rescue', 'Ambulancia', 'Ford', 'Transit', 'Techo alto', 'TRANSIT-A', 1175000],
  ['pickup', 'Pickup patrulla', 'Toyota', 'Hilux', 'Doble cabina', 'HILUX-DC', 660000],
  ['sedan', 'Sedán administrativo', 'Volkswagen', 'Jetta', 'Trendline', 'JETTA-T', 470000],
  ['service', 'Van de servicio', 'Renault', 'Kangoo', 'Carga', 'KANGOO-C', 445000],
  ['cargo', 'Camión de carga', 'Isuzu', 'ELF', 'Chasis cabina', 'ELF-C', 820000],
]
const classOptions = [
  ['pickup', 'Pickup especial'],
  ['pickup', 'Pickup patrulla'],
  ['patrol', 'Sedán patrulla'],
  ['suv', 'SUV patrulla'],
  ['suv', 'SUV mando'],
  ['sedan', 'Sedán administrativo'],
  ['van', 'Furgoneta'],
  ...Object.entries(types),
]
const opts = (o) =>
  Object.entries(o).map(([k, t]) => (
    <option key={k} value={k}>
      {t}
    </option>
  ))
const clean = (t) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
function catalogue(s, year) {
  const saved = s.jobs.flatMap((j) =>
    (j.sheet?.lines || [])
      .filter((l) => l.active && l.brand && l.model)
      .map(({ sku, type, brand, model, version, year, spec, list }) => ({
        sku,
        type,
        brand,
        model,
        version,
        year,
        spec,
        list,
      })),
  )
  const seen = new Set()
  return [
    ...sampleModels.map(([sku, type, brand, model, version, spec, list]) => ({
      sku,
      type,
      brand,
      model,
      version,
      spec,
      list,
      year,
    })),
    ...saved,
  ].filter((v) => {
    const key = clean([v.sku, v.type, v.brand, v.model, v.year, v.version, v.spec].join('/'))
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
function Field({
  label,
  name,
  value,
  set,
  choices,
  kind = 'text',
  placeholder,
  limit = 70,
  min,
  max,
  unit,
  disabled,
  autoFocus,
}) {
  const [focused, setFocused] = useState(false)
  const display =
    unit === '$' && !focused && /^\d{1,10}(\.\d{1,2})?$/.test(String(value))
      ? Number(value).toLocaleString('es-MX', { maximumFractionDigits: 2 })
      : value
  const onChange = (e) => {
    const raw = e.target.value
    // Accept pasted MXN amounts, keeping ambiguous separators invalid.
    const trimmed = unit ? raw.trim().replace(/^\$\s*/, '') : raw
    set(unit && /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(trimmed) ? trimmed.replaceAll(',', '') : trimmed)
  }
  const props = {
    name,
    value: display ?? '',
    onChange,
    disabled,
    autoFocus,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  }
  return (
    <label className="pField">
      <span>{label}</span>
      {choices ? (
        <select {...props}>{opts(choices)}</select>
      ) : (
        <span className="pInput">
          {unit && <i>{unit}</i>}
          <input
            {...props}
            type={kind}
            maxLength={limit}
            min={min}
            max={max}
            step={kind === 'number' ? 1 : undefined}
            inputMode={unit ? 'decimal' : undefined}
            placeholder={placeholder ?? (unit ? '0.00' : '')}
          />
        </span>
      )}
    </label>
  )
}
function ModelPicker({ models, l, pick, all, setAll }) {
  const [search, find] = useState('')
  const isCurrent = (m) =>
    m.sku === l.sku &&
    m.type === l.type &&
    m.brand === l.brand &&
    m.model === l.model &&
    m.spec === l.spec &&
    m.version === l.version &&
    Number(l.year) === Number(m.year)
  const featured = models.slice(0, 4)
  const current = models.find(isCurrent)
  if (current && !featured.includes(current)) featured[3] = current
  const filtered = all
    ? models.filter((m) =>
        clean([m.brand, m.model, m.type, m.year, m.version, m.spec].join(' ')).includes(clean(search)),
      )
    : featured
  return (
    <div className="modelList">
      <div className="pbar">
        {all ? (
          <button className="link" type="button" onClick={() => setAll(false)}>
            <ArrowLeft size={15} />
            Volver a la partida
          </button>
        ) : (
          <b>Modelo de vehículo</b>
        )}
        {all ? (
          <label className="finder">
            <Search size={16} />
            <input
              autoFocus
              placeholder="Buscar marca, modelo o ficha"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
        ) : (
          <button type="button" className="link" onClick={() => setAll(true)}>
            <LayoutGrid size={14} />
            Ver catálogo
          </button>
        )}
      </div>
      <div className={'pModels ' + (all ? 'all' : '')}>
        {filtered.map((m, i) => {
          const chosen = isCurrent(m)
          return (
            <button
              key={i}
              type="button"
              aria-pressed={chosen}
              onClick={() => pick(chosen ? null : m)}
              title={[m.type, m.version, m.year].join(' · ')}
            >
              <Vehicle type={m.sku} />
              <span>{titleOf(m)}</span>
              {all && (
                <small>
                  {m.year} · {m.version} · {m.spec}
                </small>
              )}
              {chosen && (
                <i>
                  <Check size={13} />
                </i>
              )}
            </button>
          )
        })}
        {!filtered.length && (
          <small>Sin coincidencias. Vuelve a la partida para capturar el vehículo manualmente.</small>
        )}
      </div>
      {all && (
        <small>Modelos guardados en esta sociedad y ejemplos de prueba. La selección copia la ficha.</small>
      )}
    </div>
  )
}
function VehicleFields({ l, i, update, models, all, setAll }) {
  const field = (key, label, etc = {}) => (
    <Field
      label={label}
      name={(key === 'direct' ? 'price' : key) + '-' + i}
      value={l[key]}
      set={(v) => update({ [key]: v })}
      {...etc}
    />
  )
  const pick = (m) => {
    update(
      m ? { ...m, list: +l.list ? l.list : m.list } : { brand: '', model: '', version: '', spec: 'BASE' },
    )
    setAll(false)
    if (!m || all) requestAnimationFrame(() => document.querySelector('[name="brand-' + i + '"]')?.focus())
  }
  let unit = l.direct
  if (l.mode !== 'direct') {
    try {
      unit = priceLine(validateLine(l)).unit / 100
    } catch {
      unit = ''
    }
  }
  return (
    <>
      <ModelPicker key={i} {...{ l, models, pick, all, setAll }} />
      {!all && (
        <>
          <div className="pbar">
            <b>Ficha del vehículo</b>
            <button
              type="button"
              className="link"
              title="Limpiar marca, modelo, versión y ficha. Conservar precios, cantidades y equipo."
              onClick={() => pick(null)}
            >
              <PencilLine size={14} />
              Captura manual
            </button>
          </div>
          <div className="pGrid four">
            <label className="pField">
              <span>Tipo de vehículo</span>
              <select
                name={'sku-' + i}
                value={classOptions.find(([sku, t]) => sku === l.sku && t === l.type)?.[1] || types[l.sku]}
                onChange={(e) => {
                  const [sku, type] = classOptions.find(([, t]) => t === e.target.value)
                  update({ sku, type })
                }}
              >
                {classOptions.map(([, t]) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            {field('brand', 'Marca', { placeholder: 'Ej. Ford' })}
            {field('model', 'Modelo', { placeholder: 'Ej. Ranger' })}
            {field('year', 'Año', { kind: 'number', min: 1900, max: 2200 })}
            {field('version', 'Versión', { placeholder: 'Ej. Doble cabina' })}
            {field('color', 'Color', { placeholder: 'Ej. Blanco' })}
            {field('spec', 'Ficha compatible', { limit: 48 })}
            {field('prep', 'Días en taller', { kind: 'number', min: 0, max: 90 })}
          </div>
          <div className="pbar">
            <b>Precio de la partida</b>
            <small>MXN · Importes con IVA</small>
          </div>
          <div className="pGrid prices">
            {field('qty', 'Cantidad', { kind: 'number', min: 1, max: 150 })}
            {field('cost', 'Costo unitario con IVA', { unit: '$' })}
            <Field
              label="Venta unitaria con IVA"
              name={'price-' + i}
              value={unit}
              unit="$"
              set={(direct) => update({ mode: 'direct', direct })}
            />
          </div>
          {l.mode !== 'direct' && (
            <small>
              Importe unitario calculado de una cotización anterior. Al modificar el precio, costo, cantidad o
              equipo se usará el importe unitario mostrado, redondeado a centavos.
            </small>
          )}
        </>
      )}
    </>
  )
}
function Equip({ l, update, copy, other, catalog, lines, review, setReview }) {
  const pieces = sum(l.equipment, (e) => Number(e.qty || 0)) * Number(l.qty || 0)
  const kit = sum(l.equipment, (e) => Number(e.qty || 0) * Math.round(Number(e.cost || 0) * 100))
  const manual = () => {
    setReview(true)
    update({ equipment: [...l.equipment, { name: '', qty: 1, cost: '', taxable: true }] })
    requestAnimationFrame(() => document.querySelector('[name="item-' + l.equipment.length + '"]')?.focus())
  }
  const patch = (i, fields) =>
    update({ equipment: l.equipment.map((e, k) => (i === k ? { ...e, ...fields } : e)) })
  return (
    <div className="pEquipment">
      <div className="pbar">
        <div className="switch eqSwitch">
          <button type="button" className={!review ? 'on' : ''} onClick={() => setReview(false)}>
            <LayoutGrid size={15} />
            Catálogo
          </button>
          <button type="button" className={review ? 'on' : ''} onClick={() => setReview(true)}>
            Selección ({l.equipment.length})
          </button>
        </div>
        <button
          type="button"
          className="link eqManual"
          aria-label="Agregar equipo"
          title="Agregar equipo manualmente"
          onClick={manual}
          disabled={l.equipment.length >= 60}
        >
          <Plus size={16} />
          Captura manual
        </button>
      </div>
      {!review ? (
        <EquipmentCatalog catalog={catalog} lines={lines} line={l} update={update} />
      ) : (
        <>
          <small>Indica las piezas por vehículo. Marca la casilla si el costo ya incluye IVA.</small>
          <Shortages catalog={catalog} lines={lines} />
          {!l.equipment.length && (
            <div className="pEmpty">
              <PackagePlus size={24} />
              <button type="button" className="link" onClick={() => setReview(false)}>
                Elegir artículos del catálogo
              </button>
            </div>
          )}
          {l.equipment.map((e, k) => (
            <div key={k} className="pKit">
              <Field
                name={'item-' + k}
                disabled={!!e.productId}
                label={e.productId || 'Concepto'}
                value={e.name}
                limit={100}
                set={(name) => patch(k, { name })}
                placeholder="Ej. Radio móvil"
              />
              <Field
                name={'count-' + k}
                label="Pzas. / ud."
                kind="number"
                min={1}
                value={e.qty}
                set={(qty) => patch(k, { qty })}
              />
              <Field
                name={'itemcost-' + k}
                label="Costo por pieza"
                unit="$"
                value={e.cost}
                set={(cost) => patch(k, { cost })}
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={e.taxable}
                  onChange={(ev) => patch(k, { taxable: ev.target.checked })}
                />
                Incluye IVA
              </label>
              <div>
                <small>Total de piezas</small>
                <b>{Number(e.qty || 0) * Number(l.qty || 0)}</b>
              </div>
              <button
                className="soft"
                type="button"
                aria-label={'Quitar equipo ' + (k + 1)}
                onClick={() => update({ equipment: l.equipment.filter((_, i) => i !== k) })}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </>
      )}
      <div className="eqFooter" aria-live="polite">
        <span>
          <b>
            {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
          </b>{' '}
          en {l.qty || 0} {+l.qty === 1 ? 'vehículo' : 'vehículos'}
        </span>
        <span>
          Equipo por vehículo <b>{Number.isFinite(kit) ? money(kit) : '—'}</b>
        </span>
        <span>
          Total de equipo <b>{Number.isFinite(kit) ? money(kit * Number(l.qty || 0)) : '—'}</b>
        </span>
      </div>
      {other && l.equipment.length > 0 && (
        <button className="link" type="button" onClick={copy}>
          <Copy size={15} />
          Aplicar equipo a las demás partidas activas sin equipo
        </button>
      )}
    </div>
  )
}
function Results({ calc, l }) {
  const profit = calc?.gain
  return (
    <div className="pResults">
      {[
        [calc?.budget, 'Costo con equipo'],
        [profit, 'Utilidad bruta sin IVA'],
        [calc?.unit, 'Venta unitaria con IVA'],
        [calc?.total, 'Total de partida con IVA'],
      ].map(([v, t], i) => (
        <div key={t}>
          <small>{t}</small>
          <b className={v < 0 ? 'loss' : ''}>{v == null ? '—' : money(v)}</b>
        </div>
      ))}
      {calc && calc.total !== calc.unit * l.qty && (
        <small className="full">
          Precio unitario redondeado. Las entregas parciales distribuyen los centavos hasta completar el total
          exacto.
        </small>
      )}
      {profit < 0 && (
        <small className="loss full">El precio de venta no cubre el costo de esta partida.</small>
      )}
    </div>
  )
}
function Summary({ lines, calcs, select, catalog }) {
  const total = (key) => sum(calcs, (v) => v?.[key] || 0)
  const ready = lines.every((l, i) => !l.active || calcs[i])
  return (
    <div className="pSummary">
      <h3>Resumen de la cotización</h3>
      <Shortages catalog={catalog} lines={lines} />
      <p>Importes en MXN para todas las partidas activas. Selecciona una para revisarla.</p>
      {lines.map(
        (l, i) =>
          l.active && (
            <button type="button" className="pSummaryLine" key={i} onClick={() => select(i)}>
              <span className="pIndex">P{i + 1}</span>
              <span>
                {titleOf(l)}
                {l.color ? ' · ' + l.color : ''}
                <small>
                  {l.qty || 0} {+l.qty === 1 ? 'ud.' : 'uds.'}
                </small>
                {l.equipment.length > 0 && (
                  <small>{l.equipment.map((e) => e.qty + ' × ' + e.name).join(', ')} por unidad</small>
                )}
              </span>
              <b>{calcs[i] ? money(calcs[i].total) : 'Completar'}</b>
              <ChevronRight size={15} />
            </button>
          ),
      )}
      {ready ? (
        <div className="pTotals">
          {[
            ['Costo de vehículos', sum(calcs, (v, i) => (v ? v.cost * lines[i].qty : 0))],
            ['Costo de equipo', sum(calcs, (v, i) => (v ? v.kit * lines[i].qty : 0))],
            ['Utilidad bruta sin IVA', total('gain')],
            ['Venta sin IVA', total('beforeTax')],
            ['IVA de venta · 16 %', total('vat')],
            ['Venta total', total('total')],
          ].map(([k, v]) => (
            <div key={k} className="pbar">
              <span>{k}</span>
              <b className={v < 0 ? 'loss' : ''}>{money(v)}</b>
            </div>
          ))}
        </div>
      ) : (
        <div className="warn">Completa las partidas activas para obtener el total de la operación.</div>
      )}
      <small>
        La utilidad bruta considera únicamente vehículos y equipo. No incluye servicios, fianzas ni otros
        cargos del proyecto.
      </small>
    </div>
  )
}

export default function Partidas({ ctx, j, close, save, section }) {
  const { s } = ctx,
    year = Number(s.today.slice(0, 4))
  const [sheet, setSheet] = useState(() => initialSheet(j, year, j?.number || 1001 + s.jobs.length))
  const [header, setHeader] = useState({
    title: '',
    customer: '',
    owner: s.actor.id,
    due: add(s.today, 30),
    terms: 30,
  })
  const [i, setIndex] = useState(() => sheet.lines.findIndex((l) => l.active))
  const [review, setReview] = useState(false)
  const [tab, setTab] = useState(section === 'Equipo' ? 'Equipo' : 'Vehículo'),
    [all, setAll] = useState(false),
    [more, setMore] = useState(false)
  const [err, error] = useState(''),
    [busy, wait] = useState(false),
    [dirty, touched] = useState(false)
  const [id] = useState(() => crypto.randomUUID())
  const ref = useRef(),
    area = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    dialog.querySelector('[name="title"]')?.focus()
    return () => dialog.close()
  }, [])
  const lines = sheet.lines,
    l = lines[i],
    qty = sum(lines, (v) => (v.active ? Number(v.qty) || 0 : 0)),
    count = lines.filter((v) => v.active).length
  const models = React.useMemo(() => catalogue(s, year), [s, year])
  const calcs = lines.map((line) => {
    if (!line.active) return null
    try {
      return priceLine(validateLine(line))
    } catch {
      return null
    }
  })
  const total = calcs.filter(Boolean).length === count ? sum(calcs, (v) => v?.total || 0) : null
  useEffect(() => {
    const card = area.current.querySelector('.pSlot.picked')
    if (card) card.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [i])
  const change = (patch) => {
    touched(true)
    setSheet((old) => ({ ...old, ...patch }))
    error('')
  }
  const patchLine = (line, patch) => {
    if (line.mode !== 'direct' && ['cost', 'qty', 'equipment'].some((key) => key in patch)) {
      try {
        return { ...line, mode: 'direct', direct: priceLine(validateLine(line)).unit / 100, ...patch }
      } catch {
        return { ...line, mode: 'direct', direct: '', ...patch }
      }
    }
    return { ...line, ...patch }
  }
  const update = (patch, idx = i) =>
    change({
      lines: lines.map((line, k) => (k === idx ? patchLine(line, patch) : line)),
    })
  const select = (k, pane = 'Vehículo') => {
    setIndex(k)
    if (pane !== 'Equipo') setReview(false)
    setTab(pane)
    setAll(false)
    if (area.current)
      area.current.scrollTop = Math.min(
        area.current.scrollTop,
        area.current.querySelector('.pHead')?.offsetHeight || 0,
      )
  }
  useEffect(() => {
    if (section === 'Equipo') select(i, 'Equipo')
  }, [section])
  const toggle = (k) => {
    if (lines[k].active && count === 1) {
      error('Se requiere al menos una partida activa. Activa otra antes de desmarcar esta.')
      return
    }
    update({ active: !lines[k].active }, k)
    if (k === i && lines[k].active)
      select(
        lines.findIndex((v, n) => n !== k && v.active),
        tab === 'Equipo' ? 'Equipo' : 'Vehículo',
      )
    else if (!lines[k].active) select(k)
  }
  const insert = (duplicate) => {
    // Fill a pristine placeholder first. Existing disabled proposals are never overwritten.
    const next = lines.findIndex(
      (v) => !v.active && Object.entries(blank(year)).every(([key, val]) => String(v[key]) === String(val)),
    )
    const arr = lines.slice(),
      slot = next === -1 ? arr.length : next
    if (slot >= lineLimit) {
      error('Se alcanzó el límite de ' + lineLimit + ' partidas.')
      return
    }
    arr[slot] = duplicate ? structuredClone(l) : blank(year, true)
    change({ lines: arr })
    select(slot)
  }
  const remove = () => {
    if (lines.at(-1).active) {
      error('Desactiva la última partida antes de quitarla.')
      return
    }
    if (!window.confirm('¿Quitar P' + lines.length + ' y su equipo de esta cotización?')) return
    change({ lines: lines.slice(0, -1) })
  }
  const discard = () => {
    if (!busy && (!dirty || window.confirm('¿Salir sin guardar los cambios en las partidas?'))) close()
  }
  const meta = (key, label, props = {}) => (
    <Field
      name={key}
      label={label}
      value={header[key]}
      set={(v) => {
        touched(true)
        error('')
        setHeader({ ...header, [key]: v })
      }}
      {...props}
    />
  )
  const commercial = (key, label, placeholder) => (
    <Field
      name={key}
      label={label}
      value={sheet[key]}
      limit={key === 'folio' ? 48 : 100}
      set={(v) => change({ [key]: v })}
      placeholder={placeholder}
    />
  )
  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    error('')
    try {
      if (!j) {
        for (const [key, message] of [
          ['title', 'Indica el nombre de la operación.'],
          ['customer', 'Indica el cliente.'],
          ['due', 'Elige la fecha de entrega.'],
          ['terms', 'Indica los días de crédito.'],
        ]) {
          if (!String(header[key]).trim()) {
            e.currentTarget.elements.namedItem(key)?.focus()
            throw Error(message)
          }
        }
      }
      const normalized = normalizeSheet(sheet)
      wait(true)
      await save({ ...(j ? {} : header), sheet: normalized }, null, {
        k: j ? 'revise' : 'create',
        id,
        j,
        rev: s.rev,
      })
    } catch (ex) {
      const slot = ex.message.match(/^P(\d+) · /)
      if (slot && lines[Number(slot[1]) - 1]?.active) {
        const index = Number(slot[1]) - 1
        const isKit = ex.message.includes('equipo')
        if (isKit) setReview(true)
        select(index, isKit ? 'Equipo' : 'Vehículo')
        const target = isKit
          ? null
          : ex.message.includes('costo de flotilla')
            ? 'cost'
            : ex.message.includes('cantidad')
              ? 'qty'
              : ex.message.includes('ficha')
                ? 'spec'
                : 'price'
        requestAnimationFrame(() =>
          area.current
            ?.querySelector(isKit ? '.pKit input:placeholder-shown' : '[name="' + target + '-' + index + '"]')
            ?.focus(),
        )
      }
      if (/folio|correo/i.test(ex.message)) {
        setMore(true)
        area.current.scrollTop = 0
      }
      error(ex.message)
      wait(false)
    }
  }
  return (
    <dialog
      className="pDialog"
      aria-label={j ? 'Editar partidas' : 'Nueva operación'}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        discard()
      }}
    >
      <form className="editor pForm" onSubmit={submit}>
        <div className="pTop">
          <div>
            <div className="pLogo">
              <FileText size={20} />
            </div>
            <div>
              <h2>{j ? 'Editar partidas' : 'Nueva operación'}</h2>
              <small>
                {s.org} · {j ? tag(j) + ' · ' + j.title : 'Cotización de vehículos'}
              </small>
            </div>
          </div>
          <button
            className="secondary"
            type="button"
            aria-label="Datos comerciales"
            title="Datos comerciales"
            aria-expanded={more}
            onClick={() => {
              setMore(!more)
              area.current.scrollTop = 0
            }}
          >
            <Settings2 size={16} />
            <span>Datos comerciales</span>
            <ChevronDown size={14} />
          </button>
          <button className="soft" type="button" aria-label="Cerrar" onClick={discard}>
            <X size={19} />
          </button>
        </div>
        <div className="pScroll" ref={area}>
          {(!j || more) && (
            <div className="pHead">
              {!j && (
                <div className="pGrid pJob">
                  {meta('title', 'Nombre de la operación', { placeholder: 'Ej. Patrullas municipales' })}
                  {meta('customer', 'Cliente', { placeholder: 'Empresa o municipio' })}
                  {meta('owner', 'Responsable', {
                    choices: Object.fromEntries(s.people.map((p) => [p.id, p.name])),
                  })}
                  {meta('due', 'Entrega prevista', { kind: 'date', min: s.today })}
                  {meta('terms', 'Crédito (días)', { kind: 'number', min: 0, max: 365 })}
                </div>
              )}
              {more && (
                <div className="pGrid pSales">
                  {commercial('folio', 'Folio de cotización')}
                  {commercial('agency', 'Agencia / proveedor')}
                  {commercial('recipient', 'Municipio / destinatario', header.customer || j?.customer)}
                  {commercial('seller', 'Vendedor')}
                  {commercial('email', 'Correo del vendedor', 'correo@ejemplo.com')}
                </div>
              )}
            </div>
          )}
          <div className="pBody">
            <aside className="pRail">
              <div className="pbar">
                <h3>
                  Partidas <span>{count}</span>
                </h3>
                <button
                  type="button"
                  className="link"
                  onClick={() => insert(false)}
                  aria-label="Añadir partida"
                >
                  <Plus size={15} />
                  Partida
                </button>
              </div>
              <small className="pHelp">Agrupa vehículos con el mismo equipo en una partida.</small>
              <div className="pSlots">
                {lines.map((v, k) => (
                  <div
                    key={k}
                    className={'pSlot ' + (v.active ? 'enabled ' : '') + (i === k ? 'picked' : '')}
                  >
                    <input
                      type="checkbox"
                      checked={v.active}
                      aria-label={'Activar P' + (k + 1)}
                      onChange={() => toggle(k)}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        v.active ? select(k, tab === 'Equipo' ? 'Equipo' : 'Vehículo') : toggle(k)
                      }
                      aria-current={i === k ? 'true' : undefined}
                    >
                      <span className="slotNo">P{k + 1}</span>
                      <span>
                        {v.active || v.brand || v.model || v.cost ? titleOf(v) : 'Sin activar'}
                        {v.active && (
                          <small>
                            {v.qty || 0} {+v.qty === 1 ? 'ud.' : 'uds.'} ·{' '}
                            {calcs[k] ? money(calcs[k].total) : 'Por completar'}
                          </small>
                        )}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
              {lines.length > 1 && !lines.at(-1).active && (
                <button type="button" className="removeLine" onClick={remove}>
                  <Trash2 size={14} />
                  Quitar última
                </button>
              )}
            </aside>
            <div className="pPane">
              <div className="pTools">
                <span className="pIndex">P{i + 1}</span>
                <div className="pTabs">
                  {[
                    ['Vehículo', CarFront],
                    ['Equipo', PackagePlus],
                    ['Resumen', ChartColumn],
                  ].map(([t, I]) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => select(i, t)}
                      className={tab === t ? 'pOn' : ''}
                    >
                      <I size={16} />
                      {t}
                      {t === 'Equipo' && l.equipment.length ? ' (' + l.equipment.length + ')' : ''}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="link pDup"
                  aria-label="Duplicar partida"
                  title="Duplicar partida"
                  onClick={() => insert(true)}
                >
                  <Copy size={15} />
                  <span>Duplicar</span>
                </button>
              </div>
              <div className="pInner">
                {tab === 'Vehículo' ? (
                  <VehicleFields {...{ l, i, update, models, all, setAll }} />
                ) : tab === 'Equipo' ? (
                  <Equip
                    catalog={s.catalog}
                    lines={lines}
                    review={review}
                    setReview={setReview}
                    l={l}
                    update={update}
                    other={lines.some((v, k) => i !== k && v.active && !v.equipment.length)}
                    copy={() =>
                      change({
                        lines: lines.map((v) =>
                          v.active && !v.equipment.length
                            ? patchLine(v, { equipment: structuredClone(l.equipment) })
                            : v,
                        ),
                      })
                    }
                  />
                ) : (
                  <Summary catalog={s.catalog} lines={lines} calcs={calcs} select={select} />
                )}
                {tab !== 'Resumen' && !all && <Results calc={calcs[i]} l={l} />}
              </div>
            </div>
          </div>
        </div>
        {err && (
          <div role="alert" className="warn pError">
            {err}
            {err.includes('Actualiza') && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('La recarga descarta los cambios sin guardar. ¿Continuar?'))
                    window.location.reload()
                }}
              >
                Actualizar
              </button>
            )}
          </div>
        )}
        <div className="pBottom">
          <div>
            <small>
              {count} {count === 1 ? 'partida activa' : 'partidas activas'} · {qty}{' '}
              {qty === 1 ? 'unidad' : 'unidades'}
            </small>
            <b>
              {total == null ? 'Por calcular' : money(total)} <span>MXN con IVA</span>
            </b>
          </div>
          <button type="button" className="secondary" onClick={discard}>
            Cancelar
          </button>
          <button className="primary" type="submit" disabled={busy}>
            <Check size={17} />
            {busy ? 'Guardando…' : j ? 'Guardar partidas' : 'Crear operación'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
