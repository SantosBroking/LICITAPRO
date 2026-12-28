import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import './style.css'
import {
  Layers,
  Warehouse,
  CalendarDays,
  ChartNoAxesCombined,
  History,
  ChevronDown,
  Plus,
  Search,
  Columns3,
  List,
  SlidersHorizontal,
  Check,
  Bell,
  Building2,
  RefreshCw,
  CheckCircle2,
  Menu,
  X,
  Truck,
  TriangleAlert,
  Clock3,
} from 'lucide-react'
import { types, phases, names } from './domain'
import { Avatar, Empty, Modal, Events, Status, tag, date, money, roles } from './ui'
import Vehicle from './Vehicle'
import Partidas from './Partidas'
import Detail from './Detail'
import Editor from './Editor'
import { Inventory, Agenda, Treasury } from './Views'

async function post(body, token) {
  const r = await fetch('/lab', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-fleet': 'private', 'x-session': token || '' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18000),
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || 'Solicitud rechazada.')
  return data
}
const nav = [
  ['Operaciones', Layers],
  ['Inventario', Warehouse],
  ['Agenda', CalendarDays],
  ['Tesorería', ChartNoAxesCombined],
  ['Actividad', History],
]
function route() {
  try {
    return location.hash.slice(1).split('/').map(decodeURIComponent)
  } catch {
    return []
  }
}
function go(...parts) {
  location.hash = parts.map(encodeURIComponent).join('/')
}
function App() {
  const [s, set] = useState(null),
    [auth, session] = useState(null),
    [err, error] = useState(''),
    [note, toast] = useState(''),
    [form, edit] = useState(null),
    [menu, pop] = useState(''),
    [link, path] = useState(route)
  const [tab, id, section] = link
  const main = nav.find((n) => n[0] === tab)?.[0] || 'Operaciones'
  const timer = useRef(),
    request = useRef(0)
  const notify = (t) => {
    toast(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => toast(''), 3200)
  }
  const load = async (org, profile) => {
    const key = ++request.current
    error('')
    pop('')
    try {
      const user = profile ? await post({ action: 'session', profile }) : auth
      const data = await post({ action: 'read', org }, user.token)
      if (key !== request.current) return
      session(user)
      set(data)
      sessionStorage.setItem('actor', data.actor.id)
      sessionStorage.setItem('org', org)
    } catch (e) {
      error(e.message)
    }
  }
  useEffect(() => {
    load(sessionStorage.getItem('org') || 'BROKING', sessionStorage.getItem('actor') || 'sa')
    const change = () => {
      path(route())
      pop('')
      edit(null)
    }
    const outside = (e) => {
      if (!e.target.closest('[data-menu]')) pop('')
    }
    const key = (e) => {
      if (e.key === 'Escape') pop('')
    }
    window.addEventListener('hashchange', change)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('hashchange', change)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [])
  if (!s)
    return (
      <div className="loading">
        <img src="/mark.svg" width="48" />
        <b>LicitaPro</b>
        {err ? (
          <>
            <span>{err}</span>
            <button className="primary" onClick={() => load('BROKING', 'sa')}>
              Reintentar con perfil de prueba
            </button>
          </>
        ) : (
          <span>Abriendo operaciones…</span>
        )}
      </div>
    )
  const person = (id) => s.people.find((m) => m.id === id),
    selected = s.jobs.find((j) => j.id === id)
  const open = (j, part = 'Resumen') => go(main, j.id, part)
  const can = (k) => s.permissions.includes(k)
  const start = (k, j, line, extra = {}) => {
    if (k === 'create' || k === 'revise') return go('Partidas', j?.id || '')
    edit({ k, j, line, extra: extra || {}, id: crypto.randomUUID(), rev: s.rev })
    pop('')
  }
  const save = async (x, file, action = form) => {
    const { k, id, j, rev } = action
    const data = await post({ action: k, id, x, ...file, org: s.org, rev, job: j?.id }, auth.token)
    set(data)
    edit(null)
    notify(names[k] + ' · #' + data.rev)
    if (k === 'revise') go('Operaciones', j.id, 'Resumen')
    if (k === 'create') go('Operaciones', id, 'Resumen')
  }
  const download = async (e) => {
    try {
      const d = await post({ action: 'download', id: e.id, org: s.org }, auth.token),
        b = Uint8Array.from(atob(d.pdf), (x) => x.charCodeAt(0))
      const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)))
        .map((i) => i.toString(16).padStart(2, '0'))
        .join('')
      if (e.sha !== h) throw Error('No se pudo verificar el original.')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([b], { type: 'application/octet-stream' }))
      a.download = 'LP-' + e.revision + '.pdf'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10000)
    } catch (e) {
      notify(e.message)
    }
  }
  const refresh = () => {
    edit(null)
    load(s.org)
  }
  const ctx = {
    simulate: (j) => go('Agenda', '', j.id),
    s,
    person,
    can,
    start,
    open,
    download,
    refresh,
    menu,
    pop,
  }
  const links = nav
    .filter(([t]) => t !== 'Tesorería' || s.money)
    .map(([t, I]) => (
      <button
        key={t}
        className={main === t ? 'active' : ''}
        onClick={() => {
          go(t)
          pop('')
        }}
      >
        <I size={17} />
        {t}
      </button>
    ))
  const alerts = s.jobs.filter((j) => j.risk).sort((a, b) => a.delta - b.delta)
  const toggle = (k) => pop(menu === k ? '' : k)
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => go('Operaciones')}>
            <img src="/mark.svg" />
            LicitaPro
          </button>
          <nav>{links}</nav>
          <div className="tools" data-menu>
            <span className="labtag">Datos de prueba</span>
            <button className="company" onClick={() => toggle('company')}>
              <Building2 size={16} />
              {s.org === 'BROKING' ? 'Broking' : 'Sathri'}
              <ChevronDown size={14} />
            </button>
            <button className="soft bell" aria-label="Alertas" onClick={() => toggle('bell')}>
              <Bell size={19} />
              {alerts.length > 0 && <i />}
            </button>
            <button
              className="profile"
              aria-label="Cambiar perfil de prueba"
              onClick={() => toggle('profile')}
            >
              <Avatar who={s.actor} />
              <ChevronDown size={14} />
            </button>
            <button className="hamb" aria-label="Navegación" onClick={() => toggle('nav')}>
              <Menu size={22} />
            </button>
            {menu === 'nav' && <div className="pop">{links}</div>}
            {menu === 'company' && (
              <div className="pop">
                <small>Sociedad activa</small>
                {['BROKING', 'SATHRI'].map((o) => (
                  <button
                    key={o}
                    onClick={() => {
                      go('Operaciones')
                      load(o)
                    }}
                  >
                    {o}
                    {s.org === o && <Check size={15} />}
                  </button>
                ))}
              </div>
            )}
            {menu === 'profile' && (
              <div className="pop">
                <small>Simular perfil · entorno privado</small>
                {s.people.map((p) => (
                  <button key={p.id} onClick={() => load(s.org, p.id)}>
                    <Avatar who={p} />
                    <div>
                      {p.name}
                      <small>{roles[p.role]}</small>
                    </div>
                    {p.id === s.actor.id && <Check size={15} />}
                  </button>
                ))}
              </div>
            )}
            {menu === 'bell' && (
              <div className="pop alerts">
                <b>Requieren atención · {alerts.length}</b>
                {!alerts.length && <Empty>Todo al día.</Empty>}
                {alerts.map((j) => (
                  <button key={j.id} onClick={() => open(j)}>
                    <Clock3 size={17} />
                    <div>
                      {j.title}
                      <small>
                        {j.next} · {date(j.date)}
                      </small>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>
      <main>
        {err && (
          <div className="warn">
            {err} <button onClick={refresh}>Actualizar</button>
          </div>
        )}
        {main === 'Operaciones' ? (
          <Board ctx={ctx} />
        ) : main === 'Inventario' ? (
          <Inventory ctx={ctx} />
        ) : main === 'Agenda' ? (
          <Agenda ctx={ctx} key={section} candidate={section} />
        ) : main === 'Tesorería' && s.money ? (
          <Treasury ctx={ctx} />
        ) : (
          <>
            <div className="top">
              <h1>Actividad</h1>
              <button className="secondary" onClick={refresh}>
                <RefreshCw />
                Actualizar
              </button>
            </div>
            <div className="sheet">
              <Events ctx={ctx} />
            </div>
          </>
        )}
        <footer>
          <span>
            <i /> Entorno de prueba · Datos ficticios
          </span>
          <span>
            {s.org} · {s.actor.name} · Rev. {s.rev}
          </span>
        </footer>
      </main>
      {tab === 'Partidas' && (id ? selected?.phase === 0 && can('revise') : can('create')) ? (
        <Partidas
          section={section}
          key={id || 'new'}
          ctx={ctx}
          j={selected}
          save={save}
          close={() => (selected ? open(selected) : go('Operaciones'))}
        />
      ) : (
        selected && (
          <Modal wide close={() => go(main)}>
            <Detail key={selected.id} j={selected} tab={section} ctx={ctx} />
          </Modal>
        )
      )}
      {form && (
        <Modal close={() => edit(null)}>
          <Editor ctx={ctx} f={form} save={save} close={() => edit(null)} />
        </Modal>
      )}
      {note && !selected && !form && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {note}
        </div>
      )}
    </>
  )
}
function Board({ ctx }) {
  const { s, can, start, person, open, menu, pop, refresh } = ctx
  const [view, mode] = useState(0),
    [text, search] = useState(''),
    [owner, filter] = useState(''),
    [scope, group] = useState('active'),
    [urgent, risk] = useState(false)
  const input = useRef()
  useEffect(() => {
    const key = (e) => {
      if (
        e.key === '/' &&
        !document.querySelector('dialog[open]') &&
        document.activeElement !== input.current
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  const norm = (x) =>
    x
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  const visible = s.jobs.filter(
    (j) =>
      (scope === 'active' ? j.phase < 4 : scope === 'archive' ? j.phase >= 4 : true) &&
      (!urgent || j.risk) &&
      (!owner || j.owner === owner) &&
      norm(
        [
          j.title,
          j.customer,
          tag(j),
          j.sheet?.folio,
          ...j.lines.flatMap((l) => [types[l.sku], l.brand, l.model, l.spec, l.version]),
          ...j.lines.flatMap((l) => l.units.map((v) => v.vin)),
        ].join(' '),
      ).includes(norm(text)),
  )
  const n = Number(!!owner) + Number(urgent) + Number(scope !== 'active')
  const reset = () => {
    filter('')
    risk(false)
    group('active')
    search('')
  }
  return (
    <>
      <div className="top">
        <div className="heading">
          <h1>Operaciones</h1>
          <span className="badge">{visible.length}</span>
        </div>
        {can('create') && (
          <button className="primary new" onClick={() => start('create')}>
            <Plus size={18} />
            Nueva operación
          </button>
        )}
      </div>
      <div className="toolbar">
        <div className="switch">
          {[
            [Columns3, 'Tablero'],
            [List, 'Lista'],
          ].map(([I, t], i) => (
            <button key={i} className={view === i ? 'on' : ''} onClick={() => mode(i)}>
              <I size={16} />
              {t}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={17} />
          <input
            placeholder="Buscar operación…"
            ref={input}
            value={text}
            onChange={(e) => search(e.target.value)}
          />
          {text ? (
            <button onClick={() => search('')} aria-label="Limpiar">
              <X size={16} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </label>
        <div data-menu className="relative">
          <button
            className={'secondary filters ' + (n ? 'tinted' : '')}
            onClick={() => pop(menu === 'filters' ? '' : 'filters')}
          >
            <SlidersHorizontal size={16} />
            Filtros {n || ''}
          </button>
          {menu === 'filters' && (
            <div className="pop">
              <b>Filtrar operaciones</b>
              <label>
                Estado
                <select value={scope} onChange={(e) => group(e.target.value)}>
                  <option value="active">Activas</option>
                  <option value="archive">Cerradas y descartadas</option>
                  <option value="all">Todas</option>
                </select>
              </label>
              <label>
                Responsable
                <select value={owner} onChange={(e) => filter(e.target.value)}>
                  <option value="">Todo el equipo</option>
                  {s.people.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={urgent} onChange={(e) => risk(e.target.checked)} />
                Requieren atención
              </label>
              <button className="link" onClick={reset}>
                Limpiar filtros
              </button>
            </div>
          )}
        </div>
        <button className="secondary square" onClick={refresh} title="Actualizar">
          <RefreshCw size={16} />
        </button>
      </div>
      {!visible.length ? (
        <div className="sheet">
          <Empty>
            Sin operaciones en esta vista.
            <button className="link" onClick={reset}>
              Ver operaciones activas
            </button>
          </Empty>
        </div>
      ) : view === 1 ? (
        <div className="sheet list">
          {visible.map((j) => (
            <button key={j.id} onClick={() => open(j)}>
              <div>
                <b>{j.title}</b>
                <small>
                  {tag(j)} · {j.customer}
                </small>
              </div>
              <Status j={j} />
              <div>
                {j.qty} uds.<small>{j.next}</small>
              </div>
              <b>{s.money ? money(j.sale) : ''}</b>
              <span>{date(j.date)}</span>
              <Avatar who={person(j.owner)} />
            </button>
          ))}
        </div>
      ) : (
        <div className={'board ' + (scope === 'archive' ? 'two' : '')}>
          {phases.map((label, i) => {
            if ((scope === 'active' && i > 3) || (scope === 'archive' && i < 4)) return null
            const items = visible.filter((j) => j.phase === i)
            return (
              <div className="lane" key={i}>
                <div className="coltitle">
                  <Status j={{ phase: i }} />
                  <span>{items.length}</span>
                </div>
                {items.map((j, z) => (
                  <Card key={j.id} ctx={ctx} j={j} cover={z === 0} />
                ))}
                {!i && can('create') ? (
                  <button className="add" onClick={() => start('create')}>
                    <Plus size={16} />
                    Agregar operación
                  </button>
                ) : (
                  !items.length && <span className="blank">Sin operaciones</span>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
function Card({ j, cover, ctx }) {
  const { s, person, open } = ctx,
    owner = person(j.owner)
  const status =
    j.phase === 0
      ? 'Evaluar oferta'
      : j.phase === 1
        ? j.free
          ? j.free + ' en inventario'
          : j.inbound
            ? j.inbound + ' en camino'
            : 'Sin cobertura'
        : j.phase === 2
          ? j.ready + ' de ' + j.qty + ' listas'
          : j.phase === 3
            ? j.receivable
              ? 'Cobro pendiente'
              : j.next
            : j.next
  const label = j.delta === 0 ? 'Hoy' : j.delta === 1 ? 'Mañana' : date(j.date)
  return (
    <button className="card" onClick={() => open(j)}>
      {cover && <Vehicle type={j.lines[0].sku} />}
      <div className="cardbody">
        <div className="ref">
          <span>{tag(j)}</span>
          <span className={'pill p' + (j.risk ? 'warn' : j.phase)}>{status}</span>
        </div>
        <h3>{j.title}</h3>
        <div className="customer">{j.customer}</div>
        <div className="value">
          <span>
            <Truck size={15} />
            {j.qty} {j.qty === 1 ? 'unidad' : 'unidades'}
          </span>
          {s.money && <b>{money(j.sale)}</b>}
        </div>
        <div className="cardbottom">
          <span className={j.risk ? 'due' : ''}>
            {j.risk ? <TriangleAlert size={15} /> : <CalendarDays size={15} />}
            {j.late ? 'Venció ' + date(j.date) : label}
          </span>
          <span className="owner">
            {owner?.name.split(' ')[0]}
            <Avatar who={owner} />
          </span>
        </div>
      </div>
    </button>
  )
}
createRoot(document.getElementById('root')).render(<App />)
