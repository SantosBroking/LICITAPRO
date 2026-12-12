// LP-2027-DEV-001 — wrappers de navegación 2027. No reescriben vistas existentes.
import { h, useState } from './lib/core.js';
import { ProjectsList } from './views/Projects.js';
import { Inbox } from './views/Inbox.js';
import FirmasView from './views/Firmas.js';

export function Work2027({ projects, companies, user, onUpdateProject, onNav, onSeenChange }) {
  const [tab,setTab]=useState('inbox');
  return h('div',null,
    h('div',{style:{display:'flex',gap:8,marginBottom:16}},
      h('button',{className:tab==='inbox'?'bp':'',onClick:()=>setTab('inbox')},'Inbox'),
      h('button',{className:tab==='firmas'?'bp':'',onClick:()=>setTab('firmas')},'Firmas')
    ),
    tab==='firmas'
      ? h(FirmasView,{projects,companies,user,onUpdateProject,onNav})
      : h(Inbox,{user,onNav,projects,onSeenChange})
  );
}

export function Commercial2027({ projects, vehicles, onNav, onUpdate, user }) {
  return h('div',null,
    h('div',{className:'card',style:{marginBottom:14,padding:'12px 14px',fontSize:12,color:'var(--t2)'}},
      'La base actual no contiene un campo fiable único para separar oportunidad, licitación y cotización. Se muestra la lista completa sin inventar clasificación.'
    ),
    h(ProjectsList,{projects,vehicles,onNav,onUpdate,user})
  );
}

export function Inventory2027({ vehicles, projects, onNav }) {
  const byId=new Map((projects||[]).map(p=>[p.id,p]));
  return h('div',null,
    h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,marginBottom:14}},
      h('div',null,
        h('h2',{style:{margin:'0 0 4px'}},'Inventario'),
        h('div',{style:{fontSize:12,color:'var(--t2)'}},'Vista de solo lectura sobre vehículos ya presentes en LicitaPro.')
      ),
      h('div',{style:{fontSize:12,color:'var(--t2)'}},String((vehicles||[]).length)+' activos')
    ),
    !(vehicles||[]).length
      ? h('div',{className:'card',style:{padding:20,color:'var(--t2)'}},'No hay activos para el filtro seleccionado.')
      : h('div',{className:'card'},
          h('div',{className:'tbl-scroll',style:{overflowX:'auto'}},
            h('table',{style:{fontSize:13}},
              h('thead',null,h('tr',null,
                ['VIN','MARCA / MODELO','AÑO','ESTATUS','PROYECTO'].map(x=>h('td',{key:x,style:{padding:'8px 6px',fontSize:11,color:'var(--t2)'}},x))
              )),
              h('tbody',null,(vehicles||[]).map(v=>{
                const p=byId.get(v.projectId);
                return h('tr',{key:v.id,style:{borderTop:'.5px solid var(--b3)'}},
                  h('td',{style:{padding:'10px 6px',fontFamily:'monospace',fontSize:11}},v.vin||'—'),
                  h('td',{style:{padding:'10px 6px',fontWeight:500}},[v.marca,v.modelo,v.version].filter(Boolean).join(' ')||'—'),
                  h('td',{style:{padding:'10px 6px'}},v.ano||'—'),
                  h('td',{style:{padding:'10px 6px'}},v.statusEntrega||v.status||'—'),
                  h('td',{style:{padding:'10px 6px'}},
                    p ? h('button',{onClick:()=>onNav('project_detail',p.id),style:{fontSize:12,padding:'4px 8px'}},p.name||p.folioProyecto||p.id) : 'Proyecto no clasificado'
                  )
                );
              }))
            )
          )
        )
  );
}
