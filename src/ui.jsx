import React from 'react'
import { X, FolderOpen, ArrowUpRight, Check, Download, ArrowRight } from 'lucide-react'
import { phases, names } from './domain'
export const money = (v, prec = false) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: prec || v % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(v / 100)
export const date = (v) =>
  v
    ? new Date(v + 'T12:00Z')
        .toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' })
        .replace('.', '')
    : '—'
export const tag = (j) => 'OP-' + j.number
export const initials = (s) =>
  s
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
export const roles = {
  director: 'Dirección',
  buyer: 'Compras',
  workshop: 'Taller',
  treasury: 'Finanzas',
  viewer: 'Consulta',
}
export function Avatar({ who }) {
  return (
    <span title={who?.name} className={'avatar ' + who?.id}>
      {initials(who?.name || '?')}
    </span>
  )
}
export function Status({ j, label }) {
  return (
    <span className={'stage s' + j.phase}>
      <i />
      {label || phases[j.phase]}
    </span>
  )
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <FolderOpen size={26} />
      {children || 'Sin registros para esta selección.'}
    </div>
  )
}
export function Modal({ close, children, wide = false }) {
  const ref = React.useRef(null)
  React.useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'drawer' : 'dialog'}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <button className="x soft" aria-label="Cerrar" onClick={close}>
          <X size={19} />
        </button>
        {children}
      </section>
    </dialog>
  )
}
export function Events({ ctx, j }) {
  const { s, person, download, open } = ctx
  const rows = s.events.filter((e) => !j || e.job === j.id)
  return (
    <div className="events">
      {!rows.length && <Empty />}
      {rows.map((e) => {
        const task = s.jobs.find((i) => i.id === e.job)
        return (
          <article key={e.id}>
            <Avatar who={person(e.actor)} />
            <div>
              <b>{names[e.action]}</b>
              {!j && task && (
                <button className="link jump" onClick={() => open(task)}>
                  {task.title} <ArrowUpRight size={13} />
                </button>
              )}
              <small>
                {person(e.actor)?.name || 'Perfil anterior'} ·{' '}
                {new Date(e.at).toLocaleString('es-MX', {
                  timeZone: 'America/Mexico_City',
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}{' '}
                · #{e.revision}
              </small>
              {e.detail && (
                <details>
                  <summary>Ver registro</summary>
                  <pre>{JSON.stringify(e.detail, null, 2)}</pre>
                  {e.sha && <small>SHA-256 · {e.sha}</small>}
                </details>
              )}
            </div>
            {e.sha && (
              <button
                className="soft"
                title="Descargar PDF"
                aria-label="Descargar PDF"
                onClick={() => download(e)}
              >
                <Download size={17} />
              </button>
            )}
          </article>
        )
      })}
    </div>
  )
}
export function Step({ children, done, action }) {
  return (
    <div className={'step ' + (done ? 'done' : '')}>
      <span>{done ? <Check size={15} /> : <ArrowRight size={15} />}</span>
      <div>{children}</div>
      {action}
    </div>
  )
}
