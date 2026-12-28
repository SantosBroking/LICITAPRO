import React,{useState} from 'react'
import {ArrowUpRight,ArrowDownLeft,Truck,Wallet,Plus,ArrowRight,ChevronRight,CalendarClock,SlidersHorizontal,RefreshCw} from 'lucide-react'
import {money,date,Avatar,Empty,Status,tag} from './ui'
import {cash,types,sum} from './domain'
export function Inventory({ctx}){
 const {s,can,start,open}=ctx
 const [query,search]=useState(''),[filter,pick]=useState('libres')
 const all=s.stock.map(v=>({...v,state:v.returned?'Devueltas':v.delivery?'Entregadas':v.line?'Asignadas':'Libres',job:s.jobs.find(j=>j.lines.some(l=>l.id===v.line))}))
 const rows=all.filter(v=>(filter==='todas'||v.state.toLowerCase()===filter)&&[v.vin,types[v.sku],v.job?.title,v.location].join(' ').toLowerCase().includes(query.toLowerCase()))
 return <>
  <div className="top"><h1>Inventario</h1>{can('stock')&&<button className="primary" onClick={()=>start('stock')}><Plus/>Ingresar unidades</button>}</div>
  <div className="toolbar wrap"><div className="switch">{['Libres','Asignadas','Entregadas','Devueltas','Todas'].map(x=><button key={x} onClick={()=>pick(x.toLowerCase())} className={filter===x.toLowerCase()?'on':''}>{x} {x==='Todas'?all.length:all.filter(v=>v.state===x).length}</button>)}</div>
  <label className="search"><input placeholder="VIN, ubicación o clase" value={query} onChange={e=>search(e.target.value)}/></label></div>
  <div className="sheet">{!rows.length&&<Empty/>}{rows.map(v=>{
   const jobs=s.jobs.filter(j=>j.award&&j.lines.some(l=>l.sku===v.sku&&l.need)).sort((a,b)=>a.due.localeCompare(b.due))
   return <div className="item" key={v.id}><Truck size={20}/><div><b>{v.vin} · {types[v.sku]}</b><small>{v.location} · {v.state}{v.returned?' · '+v.returned:''}</small></div>
    {v.job?<button className="link" onClick={()=>open(v.job,'Taller y entrega')}>{v.job.title}<ArrowUpRight size={14}/></button>:jobs.length?<div className="right">{jobs.map(j=><button className="link" key={j.id} onClick={()=>open(j,'Suministro')}>{tag(j)} · Necesita {j.lines.find(l=>l.sku===v.sku).need} · {date(j.due)} <ArrowRight size={15}/></button>)}</div>:<small>Sin demanda adjudicada</small>}</div>
  })}</div></>
}
export function Agenda({ctx}){
 const {s,open,person}=ctx
 const [mine,toggle]=useState(false)
 const jobs=s.jobs.filter(j=>j.phase<4&&(!mine||j.owner===s.actor.id))
 const tasks=[]
 for(const j of jobs){
  const add=(label,day,tab,amount)=>tasks.push({j,label,day,tab,amount})
  if(!j.award)add('Evaluar propuesta',j.date,'Suministro')
  else{
   if(j.need)add(j.free?'Reservar inventario':j.gap?'Conseguir ofertas':'Revisar propuesta de compra',j.date,'Suministro')
   for(const o of j.orders)if(o.left)add('Recibir '+o.left+' · '+o.ref,o.arrival,'Suministro')
   if(j.missing){
    if(j.onHand>j.shipped+j.ready)add('Preparar '+(j.onHand-j.shipped-j.ready)+' unidades',j.date,'Taller y entrega')
    if(!j.valid)add(j.docs.some(d=>!d.reviewer&&d.expires>=s.today)?'Revisar expediente':'Completar expediente',j.due,'Taller y entrega')
    if(j.ready)add('Entregar '+j.ready+' unidades',j.due,'Taller y entrega')
   }
   if(s.money){
    for(const d of j.deliveries)if(!d.invoice)add('Facturar acta '+d.ref,d.issued,'Finanzas',d.amount)
    for(const r of s.flows.filter(r=>r.job===j.id))add((r.incoming?'Cobrar ':'Verificar pago de ')+r.ref,r.expected,'Finanzas',r.balance)
   }
  }
 }
 tasks.sort((a,b)=>a.day.localeCompare(b.day))
 return <><div className="top"><div className="heading"><h1>Agenda</h1><span className="badge">{tasks.length}</span></div><div className="switch"><button onClick={()=>toggle(false)} className={!mine?'on':''}>Equipo</button><button onClick={()=>toggle(true)} className={mine?'on':''}>A mi cargo</button></div></div>
 <div className="sheet">{!tasks.length&&<Empty>Sin tareas pendientes.</Empty>}{tasks.map(({j,label,day,amount,tab},i)=><button key={i} className="item" onClick={()=>open(j,tab)}>
  <span className={'day '+(day<=s.today?'hot':'')}>{s.today===day?'Hoy':date(day)}</span><div><b>{label}</b><small>{j.title} · {j.customer}</small></div>{!!amount&&<b>{money(amount)}</b>}<Avatar who={person(j.owner)}/><ChevronRight size={16}/>
 </button>)}</div></>
}
function Graph({base,stress,opening,today}){
 const ticks=[...new Set([today,...stress.flows.map(f=>f.date),...base.flows.map(f=>f.date)])].sort()
 const data=[base,stress].map(s=>[opening,...ticks.map(d=>s.flows.filter(f=>f.date<=d).at(-1)?.after??opening)])
 const low=Math.min(0,...data.flat()),high=Math.max(100,...data.flat()),range=high-low
 const x=i=>20+810*i/(ticks.length),y=v=>20+155*(high-v)/range
 return <div className="graph">
 <svg viewBox="0 0 850 213" role="img" aria-label="Comparación de saldos al cierre de cada fecha">
 {[0,.25,.5,.75,1].map(z=><path key={z} d={'M20 '+(20+155*z)+'h810'} stroke="#e9edf5"/>)}<path d={'M20 '+y(0)+'h810'} stroke="#919eb9" strokeDasharray="5 4"/>
 {data.map((serie,i)=><g key={i} stroke={i?'#e67b34':'#365bea'} strokeWidth="3" fill="white"><path d={serie.map((v,z)=>(z?'H'+x(z)+'V':'M'+x(0)+' ')+y(v)).join(' ')} fill="none" strokeDasharray={i?'6 3':''}/>{serie.map((v,z)=><circle key={z} cx={x(z)} cy={y(v)} r="4"><title>{z?date(ticks[z-1]):'Inicio'} · {money(v)}</title></circle>)}</g>)}
 {['Inicio',...ticks.map(date)].map((v,z)=>z%Math.ceil(ticks.length/9)===0&&<text x={x(z)} y="203" fontSize="12" fill="#6b7589" key={z} textAnchor="middle">{v}</text>)}
 </svg><small>Azul · Base &nbsp; &nbsp; Naranja · Con demora &nbsp; &nbsp; Línea gris · Saldo cero. Saldos al cierre. El déficit incluye movimientos intradía.</small></div>
}
export function Treasury({ctx}){
 const {s,open,start,can}=ctx
 const [amt,edit]=useState('1000000'),[days,delay]=useState(14)
 const opening=Math.round(Number(amt)*100),valid=Number.isSafeInteger(opening)&&opening>=0&&amt!==''&&opening<1e12
 const base=cash(s.flows,valid?opening:0,0),stress=cash(s.flows,valid?opening:0,days)
 return <>
 <div className="top"><h1>Tesorería</h1>{can('scenario')&&<button className="primary" disabled={!valid} onClick={()=>start('scenario',null,null,{opening:amt,delay:days})}>Guardar escenario</button>}</div>
 <div className="sheet finance">
 <div className="pair"><label>Efectivo disponible hoy · MXN<input value={amt} type="number" min="0" step="0.01" onChange={e=>edit(e.target.value)}/></label><label>Demora adicional de cobro · {days} días<input type="range" min="0" max="90" value={days} onChange={e=>delay(+e.target.value)}/></label></div>
 {!valid&&<div className="warn">Indica un saldo inicial válido.</div>}
 <div className="kv">{[[base.need,'Déficit máximo base'],[stress.need,'Con demora'],[stress.need-base.need,'Capital adicional'],[stress.closing,'Saldo al final']].map(([v,t])=><div key={t}><small>{t}</small><b>{money(v)}</b></div>)}</div>
 {s.flows.length?<Graph base={base} stress={stress} opening={valid?opening:0} today={s.today}/>:<Empty>No hay facturas u órdenes abiertas.</Empty>}
 <p className="hint">Solo saldos documentados con IVA. El efectivo inicial ya incluye los movimientos registrados. Se usa la última promesa o el vencimiento. Los vencidos pasan a hoy y se descuentan pagos antes de acreditar cobros. Simulación interna sin efectos bancarios o fiscales.</p></div>
 <div className="sheet"><h3>Calendario con demora</h3>{stress.flows.map(r=><button key={r.id} className="item" onClick={()=>open(s.jobs.find(j=>j.id===r.job),'Finanzas')}>
 <span className="day">{date(r.date)}</span><div><b>{r.title}</b><small>{r.ref} · Fecha original {date(r.expected)}</small></div><div className="right"><b>{r.incoming?'+':'−'} {money(r.balance)}</b><small>Saldo {money(r.after)}</small></div><ChevronRight size={16}/></button>)}</div>
 <div className="sheet"><h3>Escenarios guardados</h3>{!s.trials.length&&<p className="hint">Guarda los supuestos para volver a comparar esta proyección.</p>}{s.trials.map(r=><details key={r.id}><summary>{r.label} · {date(r.params.today)} · Déficit de {money(r.result.base.need)} a {money(r.result.stress.need)}</summary><small>Inicial {money(r.params.opening)} · {r.params.delay} días</small><Graph {...r.result} {...r.params}/></details>)}</div>
 </>
}
