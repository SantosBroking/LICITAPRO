// LP-2027-DEV-003A — envoltorio compacto; CotizacionTab y cálculos permanecen intactos.
import { h, useState } from '../lib/core.js';
import CotizacionTab from './Cotizacion.js';
import { calcCotizacion } from '../lib/calc.js';
import { getPermissions } from '../lib/permissions.js';
import { buildQuoteSummary2027 } from '../lib/commercial2027.js';
import { fmt, pctS } from '../lib/utils.js';
import { printCotizacionCliente } from '../lib/pdf_export.js';
import { AIAnalyzerButton } from '../ui/AIAnalyzerButton.js';

const TAB_LINKS=[
  ['partidas','Partidas'],['equipo','Equipo'],['servicios','Servicios'],
  ['extras','Retornos y fianzas'],['finanzas','Finanzas'],['agente','Agente Claude']
];

export default function QuoteWorkspace2027({
  kind,record,project,projects=[],companies=[],config,user,onSaveConfig,
  onUpdateProject,onUpdateStandalone,onLink,onNav,onBack
}){
  if(!getPermissions(user).isAdmin) return h('div',{className:'card',style:{padding:18}},'No autorizado');

  const standalone=kind==='standalone';
  const source=standalone?record:project;
  if(!source) return h('div',{className:'card',style:{padding:18}},'Cotización no encontrada');

  const cot=standalone?record.cotizacion:(project.cotizacion||{});
  const [activeTab,setActiveTab]=useState('partidas');
  const [linkProjectId,setLinkProjectId]=useState('');
  const [analysisMsg,setAnalysisMsg]=useState('');
  const summary=buildQuoteSummary2027(cot);
  const society=standalone?(record.sociedad||'Sin clasificar'):(project.company||project.empresaLicitante||'Sin clasificar');
  const title=standalone?(record.clienteNombre||'Cotización independiente'):(project.name||project.id);
  const companyObj=(companies||[]).find(c=>c.name===society)||null;
  const linkedProject=standalone&&record.linkedProjectId?(projects||[]).find(p=>p.id===record.linkedProjectId):null;

  const memoryProject=standalone?{
    id:'standalone:'+record.id,name:title,dependencia:record.clienteNombre||'',company:record.sociedad||'',
    empresaLicitante:record.sociedad||'',cotizacion:cot,montoEstimado:0,docs:[],activity:[],firmas:[],ordenesCompra:[]
  }:project;

  const updateFromCotizador=updated=>{
    if(standalone) onUpdateStandalone&&onUpdateStandalone(record.id,{cotizacion:updated.cotizacion});
    else onUpdateProject&&onUpdateProject(updated);
  };

  const printPdf=async()=>{
    const calc=calcCotizacion(cot);
    await printCotizacionCliente({project:memoryProject,cot,calc,config,companyObj});
  };

  const summaryRows=[
    ['Venta total','ventaTotal',fmt],['Venta sin IVA','ventaSIVA',fmt],['IVA','ivaVenta',fmt],
    ['Costo total c/IVA','costoTotalCIVA',fmt],['Utilidad bruta','utilBruta',fmt],['Utilidad neta','utilNeta',fmt],
    ['Margen','margen',pctS],['Margen neto','margenNeto',pctS],['Retornos','totalRetornos',fmt],
    ['Fianzas','totalFianzas',fmt],['Unidades','unidades',v=>String(v??0)]
  ];

  return h('div',null,
    h('div',{style:{position:'sticky',top:0,zIndex:20,background:'var(--bg3)',paddingBottom:10}},
      h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10,flexWrap:'wrap'}},
        h('div',null,
          h('button',{onClick:onBack,style:{fontSize:11,minHeight:40,marginBottom:6}},'← Comercial'),
          h('div',{className:'page-title'},cot.folio||'Sin folio'),
          h('div',{style:{fontSize:12,color:'var(--t2)',marginTop:3}},title+' · '+society+' · '+(standalone?(record.linkedProjectId?'Vinculada':'Independiente'):'Vinculada')),
          h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:3}},'Versión '+(cot.version||'V1')+' · Versionado formal: pendiente (003B)')
        ),
        h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},
          h('button',{onClick:printPdf,style:{minHeight:44}},'Generar PDF'),
          !standalone&&h('button',{onClick:()=>onNav('project_detail',project.id,'resumen'),style:{minHeight:44}},'Analizador de bases'),
          standalone&&h(AIAnalyzerButton,{config,tipo:'bases',label:'Analizador de bases',onResult:r=>{
            const n=[r?.objetoLicitacion,r?.dependencia,r?.numeroLicitacion].filter(Boolean).join(' · ');
            setAnalysisMsg(n?'Análisis disponible: '+n:'Análisis completado; no se aplicó a ningún proyecto.');
          }})
        )
      ),
      analysisMsg&&h('div',{style:{fontSize:11,color:'var(--t2)',marginTop:6}},analysisMsg),
      h('div',{style:{display:'flex',gap:5,overflowX:'auto',marginTop:10,paddingBottom:3}},
        TAB_LINKS.map(([id,label])=>h('button',{key:id,className:activeTab===id?'bp':'',onClick:()=>setActiveTab(id),style:{fontSize:11,minHeight:40,whiteSpace:'nowrap'}},label))
      )
    ),

    standalone&&!record.linkedProjectId&&h('div',{className:'card',style:{marginBottom:12}},
      h('div',{style:{fontSize:13,fontWeight:600,marginBottom:10}},'Datos de la cotización independiente'),
      h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}},
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Cliente',
          h('input',{value:record.clienteNombre||'',onChange:e=>onUpdateStandalone(record.id,{clienteNombre:e.target.value}),style:{marginTop:4}})
        ),
        h('label',{style:{fontSize:11,color:'var(--t2)'}},'Sociedad',
          h('select',{value:record.sociedad||'',onChange:e=>onUpdateStandalone(record.id,{sociedad:e.target.value}),style:{marginTop:4}},
            h('option',{value:''},'— Seleccionar —'),h('option',{value:'BROKING'},'BROKING'),h('option',{value:'SATHRI'},'SATHRI')
          )
        )
      ),
      h('label',{style:{fontSize:11,color:'var(--t2)'}},'Notas del cliente',
        h('textarea',{value:record.clienteNotas||'',onChange:e=>onUpdateStandalone(record.id,{clienteNotas:e.target.value}),rows:2,style:{marginTop:4,resize:'vertical'}})
      )
    ),

    standalone&&record.linkedProjectId&&h('div',{className:'card',style:{marginBottom:12,fontSize:12}},
      'Vinculada a ',linkedProject?h('button',{onClick:()=>onNav('project_detail',linkedProject.id,'cotizacion')},linkedProject.name||linkedProject.id):record.linkedProjectId,
      ' · el registro independiente quedó en solo lectura.'
    ),

    h('div',{className:'grid-2 mob-1col',style:{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(250px,320px)',gap:12,alignItems:'start'}},
      h('div',{style:{minWidth:0}},
        !standalone||!record.linkedProjectId
          ? h(CotizacionTab,{project:memoryProject,onUpdate:updateFromCotizador,activeTab,setActiveTab,config,onSaveConfig,user})
          : h('div',{className:'card',style:{padding:18,color:'var(--t2)'}},'Esta cotización ya está vinculada. Edítala desde el proyecto.')
      ),
      h('div',{style:{minWidth:0}},
        h('details',{className:'card',open:true,style:{position:'sticky',top:76,bottom:8}},
          h('summary',{style:{fontSize:13,fontWeight:700,minHeight:44,cursor:'pointer'}},'Resumen'),
          h('div',{style:{fontSize:10,color:'var(--t3)',marginBottom:8}},'Resultado del motor vigente (calc.js)'),
          summaryRows.map(([label,key,format])=>h('div',{key,style:{display:'flex',justifyContent:'space-between',gap:8,padding:'6px 0',borderBottom:'.5px solid var(--b3)',fontSize:11}},
            h('span',{style:{color:'var(--t2)'}},label),h('strong',null,format(summary.values[key]))
          )),
          h('div',{style:{marginTop:10,fontSize:11,fontWeight:700}},'Costos pendientes · '+summary.missingCosts.length),
          summary.missingCosts.length===0
            ? h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:4}},'Ninguno')
            : summary.missingCosts.map(m=>h('button',{key:m.key,onClick:()=>setActiveTab(m.sourceType==='service'?'servicios':'equipo'),style:{width:'100%',textAlign:'left',fontSize:10,padding:'6px 8px',marginTop:4}},m.name+' · '+m.error))
        ),
        h('div',{className:'card',style:{marginTop:12,fontSize:11,lineHeight:1.5}},
          h('div',{style:{fontWeight:700,marginBottom:5}},'Autorizaciones DF-001'),
          h('div',null,'Participación: Santiago'),
          h('div',null,'Validación financiera oferta definitiva: Mau'),
          h('div',null,'Aprobación oferta definitiva: Santiago'),
          h('div',null,'Aprobación independiente oferta definitiva: Thiago'),
          h('div',{style:{marginTop:6,color:'var(--t2)'}},'Requiere versiones congeladas — disponible en 003C')
        ),
        standalone&&!record.linkedProjectId&&h('div',{className:'card',style:{marginTop:12}},
          h('div',{style:{fontSize:12,fontWeight:700,marginBottom:6}},'Vincular a proyecto'),
          h('select',{value:linkProjectId,onChange:e=>setLinkProjectId(e.target.value),style:{marginBottom:8}},
            h('option',{value:''},'— Seleccionar proyecto —'),
            (projects||[]).map(p=>h('option',{key:p.id,value:p.id},(p.name||p.id)+' · '+(p.company||'Sin sociedad')))
          ),
          h('button',{className:'bp',disabled:!linkProjectId,onClick:()=>onLink&&onLink(record.id,linkProjectId),style:{width:'100%',minHeight:44}},'Vincular a proyecto'),
          h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:6}},'No se permite desvincular en 003A.')
        )
      )
    )
  );
}
