// primitives.js — Componentes UI reutilizables (sin htm, sin eval)
import { h, useState, useEffect } from '../lib/core.js';
import { STATUSES } from '../lib/constants.js';
import { signedUrl } from '../lib/supabase.js';

const s = style => style; // identidad para claridad

// Imagen que resuelve URLs firmadas para archivos privados de Storage.
// Para base64 (data:) y URLs externas las usa directo. Para storage privado,
// pide una URL firmada temporal antes de mostrar.
export function StorageImg({ src, alt, style, fallback }) {
  const [resolved, setResolved] = useState(src && src.startsWith('data:') ? src : '');
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancel = false;
    setError(false);
    if (!src) { setResolved(''); return; }
    if (src.startsWith('data:')) { setResolved(src); return; }
    // Resolver URL firmada. Fase 0D: signedUrl() ahora regresa null explícito
    // si no pudo firmar — se trata como error (muestra fallback), no como
    // "sigue cargando" para siempre.
    signedUrl(src, 3600).then(u => {
      if (cancel) return;
      if (!u) { setError(true); return; }
      setResolved(u);
    }).catch(() => { if (!cancel) setError(true); });
    return () => { cancel = true; };
  }, [src]);
  if (!src || error) return fallback || null;
  if (!resolved) return h('div', { style:{ ...style, background:'var(--bg2)', display:'flex', alignItems:'center', justifyContent:'center', color:'var(--t3)', fontSize:10 } }, '…');
  return h('img', { src:resolved, alt:alt||'', style, onError:()=>setError(true) });
}

export function Badge({ statusId }) {
  const st = STATUSES.find(x => x.id === statusId);
  if (!st) return h('span', { style:{ fontSize:11, color:'var(--t3)' } }, '—');
  return h('span', { style:{ background:st.bg, color:st.tx, fontSize:11, padding:'3px 12px', borderRadius:14, fontWeight:500, whiteSpace:'nowrap', display:'inline-block' } }, st.label);
}

export function AlertChip({ level, text }) {
  if (!level) return null;
  return h('span', { className: level==='r'?'alert-r':'alert-y', style:{ fontSize:11, padding:'3px 10px', borderRadius:12, fontWeight:500, display:'inline-flex', alignItems:'center', gap:6 } }, '● ', text);
}

export function Metric({ label, value, sub, sc, icon, definition }) {
  return h('div', { className:'metric', title:definition },
    h('div', { style:{ fontSize:10, color:'var(--t3)', marginBottom:4, display:'flex', alignItems:'center', gap:4, fontWeight:600, letterSpacing:'.4px', textTransform:'uppercase', lineHeight:1 } }, icon && h('span', null, icon), label),
    h('div', { style:{ fontSize:'clamp(15px,3vw,20px)', fontWeight:600, color:'var(--t1)', letterSpacing:'-0.3px', lineHeight:1.2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' } }, value),
    sub && h('div', { style:{ fontSize:10, color:sc||'var(--t2)', marginTop:3, fontWeight:400, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' } }, sub),
    definition&&h('details',null,h('summary',{style:{fontSize:11,cursor:'pointer'}},'Definición'),h('div',{style:{fontSize:12}},definition)),
  );
}

export function Inp({ label, value, onChange, type, placeholder, options, textarea, hint }) {
  const isNum = type === 'number';
  const fmtI  = n => (n == null || n === '' || n === 0) ? '' : Number(n).toLocaleString('es-MX', { maximumFractionDigits:6 });
  const parseI = s => { const n = Number(String(s).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
  const [locI, setLocI] = useState(isNum ? fmtI(value) : undefined);
  useEffect(() => { if (isNum) setLocI(fmtI(value)); }, [value]);
  return h('div', { style:{ marginBottom:14 } },
    label && h('label', { style:{ display:'block', fontSize:12, color:'var(--t2)', marginBottom:5, fontWeight:500 } }, label),
    options
      ? h('select', { value:value||'', onChange:e=>onChange(e.target.value) },
          h('option', { value:'' }, '— Seleccionar —'),
          (value && !options.includes(value) ? [value, ...options] : options).map(o => h('option', { key:o, value:o }, o))
        )
      : textarea
      ? h('textarea', { value:value||'', onChange:e=>onChange(e.target.value), placeholder:placeholder||'', rows:3, style:{ resize:'vertical' } })
      : isNum
        ? h('input', { type:'text', inputMode:'decimal', value:locI||'', placeholder:placeholder||'0',
            onChange: e => { if (/^[\d,\.]*$/.test(e.target.value)) setLocI(e.target.value); },
            onBlur:  e => { const n = parseI(e.target.value); setLocI(fmtI(n)); onChange(n); },
            style: { textAlign:'right', fontVariantNumeric:'tabular-nums' } })
        : h('input', { type:type||'text', value:value==null?'':value, onChange:e=>onChange(e.target.value), placeholder:placeholder||'' }),
    hint && h('div', { style:{ fontSize:11, color:'var(--t3)', marginTop:4 } }, hint),
  );
}

export function NumInput({ value, onChange, style: st, placeholder }) {
  const fmt = n => n == null || n === '' || n === 0 ? '' : Number(n).toLocaleString('es-MX', { maximumFractionDigits: 6 });
  const parse = s => { const n = Number(String(s).replace(/,/g,'')); return isNaN(n) ? 0 : n; };
  const [local, setLocal] = useState(fmt(value));
  useEffect(() => { setLocal(fmt(value)); }, [value]);
  return h('input', {
    type: 'text', inputMode: 'decimal', value: local, placeholder: placeholder || '0',
    onChange: e => {
      const raw = e.target.value;
      // Permitir solo dígitos, puntos y comas mientras escribe
      if (/^[\d,\.]*$/.test(raw)) setLocal(raw);
    },
    onBlur: e => {
      const n = parse(e.target.value);
      setLocal(fmt(n));
      onChange(n);
    },
    style: Object.assign({ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }, st || {}),
  });
}

export function EmptyState({ title, description, actionLabel, onAction, icon }) {
  return h('div', { className:'empty' },
    icon && h('div', { style:{ fontSize:48, marginBottom:16, opacity:.3 } }, icon),
    h('h3', null, title),
    description && h('p', { style:{ fontSize:13, maxWidth:400, margin:'0 auto 20px' } }, description),
    actionLabel && onAction && h('button', { className:'bp', onClick:onAction }, actionLabel),
  );
}

export function ConfirmAction({ label, onConfirm, style: st={}, dangerous }) {
  const [c, setC] = useState(false);
  if (!c) return h('button', { onClick:()=>setC(true), style:{ ...st, color:dangerous?'#E24B4A':undefined } }, label);
  return h('span', { style:{ display:'inline-flex', gap:6, alignItems:'center' } },
    h('span', { style:{ fontSize:11, color:'var(--t2)' } }, '¿Confirmar?'),
    h('button', { onClick:()=>{ onConfirm(); setC(false); }, style:{ ...st, background:'#E24B4A', color:'#fff', border:'none', fontSize:11, padding:'4px 10px' } }, 'Sí'),
    h('button', { onClick:()=>setC(false), style:{ fontSize:11, padding:'4px 10px' } }, 'No'),
  );
}

export function Modal({ title, children, onClose, maxWidth }) {
  useEffect(() => {
    const fn = e => { if (e.key==='Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  return h('div', { onClick:onClose, style:{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:20, backdropFilter:'blur(2px)' } },
    h('div', { onClick:e=>e.stopPropagation(), style:{ background:'var(--bg1)', borderRadius:'var(--rl)', padding:'24px 28px', maxWidth:maxWidth||460, width:'100%', border:'.5px solid var(--b2)', boxShadow:'0 20px 60px rgba(0,0,0,0.3)' } },
      title && h('div', { style:{ fontSize:16, fontWeight:500, marginBottom:14, display:'flex', justifyContent:'space-between', alignItems:'center' } },
        title,
        h('button', { onClick:onClose, style:{ background:'transparent', border:'none', fontSize:20, color:'var(--t3)', padding:0, cursor:'pointer', lineHeight:1 } }, '×'),
      ),
      children,
    ),
  );
}

export function DeleteConfirmModal({ title, message, warning, onConfirm, onCancel, confirmLabel }) {
  return h(Modal, { title, onClose:onCancel },
    h('div', { style:{ fontSize:13, lineHeight:1.6, marginBottom:14, whiteSpace:'pre-wrap' } }, message),
    warning && h('div', { style:{ background:'#FCEBEB', color:'#791F1F', fontSize:12, padding:'10px 14px', borderRadius:'var(--r)', marginBottom:16, borderLeft:'3px solid #E24B4A' } }, '⚠ ', warning),
    h('div', { style:{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:8 } },
      h('button', { onClick:onCancel }, 'Cancelar'),
      h('button', { onClick:onConfirm, style:{ background:'#E24B4A', color:'#fff', border:'none', fontWeight:500, padding:'8px 18px' } }, confirmLabel||'Sí, eliminar'),
    ),
  );
}

export function InfoModal({ title, message, details, onClose }) {
  return h(Modal, { title, onClose },
    h('div', { style:{ fontSize:13, lineHeight:1.6, marginBottom:14, whiteSpace:'pre-wrap' } }, message),
    details && h('div', { style:{ background:'var(--bg2)', fontSize:12, padding:'12px 14px', borderRadius:'var(--r)', marginBottom:16, maxHeight:200, overflowY:'auto' } }, details),
    h('div', { style:{ display:'flex', justifyContent:'flex-end' } },
      h('button', { className:'bp', onClick:onClose }, 'Entendido'),
    ),
  );
}
