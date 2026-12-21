[stdout cut: the last 4000 of 49316 bytes]
left'}},'Cerrar sesión')
      ) : h('div', { className:'sidebar-footer' },
        h('div', { className:'sidebar-email' }, user.email),
        IS_DEMO ? h('div', { style:{ fontSize:11, color:'var(--t3)' } }, 'Perfil demo — usa el selector superior') : h('button', { onClick:()=>signOut(), style:{ fontSize:12, padding:'6px 12px', width:'100%', color:'var(--t2)', textAlign:'left' } }, 'Cerrar sesión'),
      ),
    ),

    // Header móvil
    h('div', { className:'mobile-header', style:(IS_DEMO||IS_PREVIEW_EXISTING)?{top:42}:undefined },
      h('button', { onClick:()=>setMobileMenuOpen(true), style:{ border:'none', background:'transparent', fontSize:22, cursor:'pointer', padding:'4px 6px' } }, '☰'),
      h('div', { className:'mobile-header-title' }, 'LicitaPro'),
      h('button', { className:'bp', onClick:()=>nav('project_new'), style:{ fontSize:12, padding:'6px 12px' } }, '+ Nuevo'),
    ),

    // Drawer móvil
    mobileMenuOpen && h('div', { className:'mobile-drawer open' },
      h('div', { className:'mobile-drawer-overlay', onClick:()=>setMobileMenuOpen(false) }),
      h('div', { className:'mobile-drawer-panel' },
        h('div', { style:{ marginBottom:20 } },
          h('div', { className:'sidebar-brand' }, 'LICITAPRO'),
          h('div', { className:'sidebar-name' }, 'LicitaPro'),
          h('div', { style:{ fontSize:11, color:'var(--t3)', marginTop:4, textTransform:'capitalize' } }, new Date().toLocaleDateString('es-MX', { weekday:'long', day:'numeric', month:'long', year:'numeric' })),
        ),
        nav2027 && h('div',{style:{marginBottom:14}},
          h('label',{style:{display:'block',fontSize:10,color:'var(--t3)',marginBottom:4}},'SOCIEDAD'),
          h('select',{value:societyFilter,onChange:e=>setSocietyFilter(e.target.value),style:{width:'100%',fontSize:12,padding:'7px 8px'}},
            SOCIETY_OPTIONS.filter(s=>s!=='Sin clasificar'||isAdmin).map(s=>h('option',{key:s,value:s},s))
          )
        ),
        drawerItems.map(item => {
          const active = effectiveView===item.id || (item.id==='projects' && effectiveView.startsWith('project'));
          return h('button', { key:item.id, onClick:()=>{ nav(item.id); setMobileMenuOpen(false); }, className:'nav-item' + (active?' active':''), style:{ marginBottom:2, display:'flex', alignItems:'center', justifyContent:'space-between' } },
            h('span', null, item.icon && h('span', { className:'nav-icon' }, item.icon), item.label),
          );
        }),
        h('div', { style:{ marginTop:20, paddingTop:16, borderTop:'1px solid var(--b1)' } },
          h('div', { style:{ fontSize:11, color:'var(--t3)', marginBottom:8 } }, user.email),
          IS_DEMO ? h('div', { style:{ fontSize:11, color:'var(--t3)' } }, 'Perfil demo — usa el selector superior') : h('button', { onClick:()=>signOut(), style:{ fontSize:12, padding:'6px 12px', width:'100%', color:'var(--t2)', textAlign:'left' } }, 'Cerrar sesión'),
        ),
      ),
    ),

    // Nav inferior móvil
    h('div', { className:'mobile-nav' },
      h('div', { className:'mobile-nav-inner' },
        MOBILE_NAV.map(item => {
          const active = item.id==='more' ? mobileMenuOpen : (effectiveView===item.id || (item.id==='projects' && effectiveView.startsWith('project')));
          return h('button', { key:item.id, onClick:()=>item.id==='more'?setMobileMenuOpen(true):nav(item.id), className:'mobile-nav-btn' + (active?' active':''), style:{ position:'relative' } },
            item.icon && h('span', { className:'nav-dot' }, item.icon),
            item.label,
            nav2027 && item.id==='work' && mobileWorkCount>0 && h('span',{style:{position:'absolute',top:2,right:6,minWidth:16,height:16,borderRadius:8,background:'var(--red)',color:'#fff',fontSize:9,lineHeight:'16px',textAlign:'center',padding:'0 3px'}},String(Math.min(mobileWorkCount,99))),
          );
        })
      ),
    ),

    // Contenido principal
    h('main', { className:'main-content' }, content),
  );
}