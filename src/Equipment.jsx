import React, { useState } from 'react'
import {
  Radio,
  Lightbulb,
  Shield,
  Camera,
  MapPin,
  Package,
  Paintbrush,
  Wrench,
  Truck,
  Plug,
  Plus,
  Minus,
  Search,
  ArrowLeftRight,
} from 'lucide-react'
import { money } from './ui'
import './equipment.css'

const icons = {
  Radio,
  Video: Camera,
  GPS: MapPin,
  Imagen: Paintbrush,
  'Luces / Sirenas': Lightbulb,
  Fierros: Shield,
  Consumibles: Plug,
  'Mano de obra': Wrench,
  Traslados: Truck,
}
const normalize = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
const rank = (p) => (p.stock === null ? 2 : p.stock ? 0 : 1)
export function demand(lines) {
  const totals = new Map()
  for (const l of lines)
    if (l.active)
      for (const e of l.equipment) {
        if (e.productId)
          totals.set(e.productId, (totals.get(e.productId) || 0) + Number(l.qty || 0) * Number(e.qty || 0))
      }
  return totals
}
export function shortages(catalog, lines) {
  const needs = demand(lines)
  return catalog
    .filter((p) => p.stock !== null && needs.get(p.id) > p.stock)
    .map((p) => ({ ...p, missing: needs.get(p.id) - p.stock }))
}
export function Shortages({ catalog, lines }) {
  const missing = shortages(catalog, lines)
  if (!missing.length) return null
  return (
    <div className="eqShort">
      <b>Faltantes en la cotización</b>
      {missing.map((p) => (
        <span key={p.id}>
          {p.name} · {p.missing} por conseguir
        </span>
      ))}
    </div>
  )
}
export function EquipmentCatalog({ catalog, lines = [], line, update, ctx }) {
  const [query, search] = useState(''),
    [category, choose] = useState(''),
    [available, filter] = useState(false)
  const needs = demand(lines)
  const chosen = new Map(line?.equipment.filter((e) => e.productId).map((e) => [e.productId, e]))
  const rows = catalog
    .filter(
      (p) =>
        (!available || p.stock > 0) &&
        (!category || p.category === category) &&
        normalize([p.name, p.id, p.category].join(' ')).includes(normalize(query)),
    )
    .sort((a, b) => rank(a) - rank(b))
  const pending = line ? rows.filter((p) => !chosen.has(p.id)) : []
  const toItem = (p) => ({ productId: p.id, name: p.name, qty: 1, cost: p.cost, taxable: true })
  const set = (p, qty) => {
    const selected = chosen.get(p.id)
    const equipment = !selected
      ? [...line.equipment, toItem(p)]
      : qty === 0
        ? line.equipment.filter((e) => e !== selected)
        : line.equipment.map((e) => (e === selected ? { ...e, qty } : e))
    update({ equipment })
  }
  const full = line?.equipment.length >= 60
  const editing = !!line
  return (
    <div className={'eqCatalog ' + (editing ? '' : 'eqWarehouse')}>
      <div className="eqFilters">
        <label className="eqSearch">
          <Search size={16} />
          <input
            placeholder="Buscar equipo o clave"
            type="search"
            aria-label="Buscar equipo o clave"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
          />
        </label>
        <select aria-label="Categoría de equipo" value={category} onChange={(e) => choose(e.target.value)}>
          <option value="">Todas las categorías</option>
          {[...new Set(catalog.map((p) => p.category))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={available} onChange={(e) => filter(e.target.checked)} />
          Solo en existencia
        </label>
      </div>
      {editing &&
        (category || query.trim()) &&
        pending.length > 1 &&
        pending.length + line.equipment.length <= 60 && (
          <div className="eqBatch">
            <button
              type="button"
              className="link"
              onClick={() => update({ equipment: [...line.equipment, ...pending.map(toItem)] })}
            >
              <Plus size={15} />
              Agregar {pending.length} artículos más
            </button>
            <small>1 por vehículo</small>
          </div>
        )}
      {full && <small>Esta partida ya tiene 60 conceptos. Quita alguno para agregar otro.</small>}
      {editing && (
        <small className="eqMobileLabel">
          {rows.length} {rows.length === 1 ? 'artículo' : 'artículos'} · Cantidades por vehículo
        </small>
      )}
      <div className="eqTable">
        <div className="eqRow eqHead">
          <span>Artículo ({rows.length})</span>
          <span>Existencia</span>
          <span>{editing || ctx.s.money ? 'Costo / pza.' : ''}</span>
          <span>{editing ? 'Pzas. / vehículo' : ''}</span>
        </div>
        <div className="eqList" key={[query, category, available].join('|')}>
          {!rows.length && (
            <div className="eqNone">Sin resultados. Prueba otra búsqueda o cambia los filtros.</div>
          )}
          {rows.map((p) => {
            const item = chosen.get(p.id),
              needed = needs.get(p.id) || 0
            const Icon = icons[p.category] || Package
            const missing = p.stock !== null && needed > p.stock
            const title = (
              <>
                <i>
                  <Icon size={18} />
                </i>
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.id} · {p.category}
                  </small>
                </span>
              </>
            )
            return (
              <div key={p.id} className={'eqRow' + (item ? ' eqChosen' : '')}>
                {editing ? (
                  <button
                    type="button"
                    className="eqName"
                    aria-pressed={!!item}
                    disabled={!item && full}
                    onClick={() => set(p, item ? 0 : 1)}
                  >
                    {title}
                  </button>
                ) : (
                  <div className="eqName">{title}</div>
                )}
                <div className="eqStock">
                  <span className={p.stock === null ? 'na' : p.stock === 0 ? 'none' : missing ? 'low' : ''}>
                    {p.stock === null ? 'No aplica' : p.stock === 0 ? 'Agotado' : p.stock + ' en stock'}
                  </span>
                  {needed > 0 && p.stock !== null && (
                    <small className={missing ? 'short' : ''}>
                      {missing
                        ? needed - p.stock === 1
                          ? 'Falta 1'
                          : 'Faltan ' + (needed - p.stock)
                        : needed + (needed === 1 ? ' requerida' : ' requeridas')}
                    </small>
                  )}
                </div>
                <span className="eqPrice">
                  {p.cost != null &&
                    (item && (!Number.isFinite(+item.cost) || !+item.cost)
                      ? 'Por definir'
                      : money(Math.round(Number(item?.cost ?? p.cost) * 100)))}
                </span>
                {editing ? (
                  item ? (
                    <div className="eqStepper">
                      <button
                        type="button"
                        aria-label={'Restar ' + p.name}
                        onClick={() => set(p, Math.max(0, Number(item.qty) - 1))}
                      >
                        <Minus size={14} />
                      </button>
                      <b>{item.qty || 0}</b>
                      <button
                        type="button"
                        aria-label={'Sumar ' + p.name}
                        disabled={+item.qty >= 1000}
                        onClick={() => set(p, Number(item.qty) + 1)}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="eqAdd"
                      disabled={full}
                      aria-label={'Agregar ' + p.name}
                      onClick={() => set(p, 1)}
                    >
                      <Plus size={15} />
                      Agregar
                    </button>
                  )
                ) : (
                  p.stock !== null &&
                  ctx.can('equipmentMove') && (
                    <button
                      className="link eqMove"
                      onClick={() => ctx.start('equipmentMove', null, null, p)}
                      aria-label={'Movimiento de ' + p.name}
                    >
                      <ArrowLeftRight size={15} />
                      Movimiento
                    </button>
                  )
                )}
              </div>
            )
          })}
        </div>
      </div>
      <small className="eqHint">
        {editing
          ? 'Las existencias de prueba se comparan con todas las partidas activas. Cotizar no reserva piezas.'
          : 'Existencias de prueba por sociedad. Los servicios no manejan inventario físico.'}
      </small>
    </div>
  )
}
