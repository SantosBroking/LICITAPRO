// LP-2027-DEV-002 — datos 100% ficticios, con fechas relativas al día de apertura.
import { newCotizacion } from '../lib/calc.js';
import { DEFAULT_CONFIG } from '../lib/constants.js';
import { DEMO_PROFILES, DEMO_DEFAULT_PROFILE_ID } from './profiles.js';
import { applyCommercialFixtures2027 } from './fixtures_commercial2027.js';
import { applyProjectFixtures2027 } from './fixtures_projects2027.js';
import { applyInventoryFixtures2027 } from './fixtures_inventory2027.js';
import { applySupplyFixtures2027 } from './fixtures_supply2027.js';

export const DEMO_WORKSPACE_ID='demo-workspace-lp2027';
export const DEMO_STATE_VERSION=10;
const DAY=86400000;
const clone=v=>JSON.parse(JSON.stringify(v));
const isoDay=offset=>new Date(Date.now()+offset*DAY).toISOString().slice(0,10);
const isoStamp=(offset,hour=12)=>{const d=new Date(Date.now()+offset*DAY);d.setUTCHours(hour,0,0,0);return d.toISOString();};

function quote(folio,{tipo,marca,modelo,cantidad,costo,techo}) {
  const q=newCotizacion(folio),p=q.partidas[0];
  Object.assign(p,{activo:true,tipo,marca,modelo,ano:new Date().getUTCFullYear()+1,version:'DEMO',cantidad,costoMSMS:costo,techo,utilidadDeseada:Math.max(0,techo-costo)});
  q.fechaCotizacion=isoDay(0);
  q.condicionesComerciales='Escenario completamente ficticio para validación de preview.';
  q.agenciaProveedor='Proveedor Demo';
  return q;
}

function standaloneQuote(id,sociedad,clienteNombre,createdBy,partida) {
  const cotizacion=newCotizacion();
  const p=cotizacion.partidas[0];
  Object.assign(p,{activo:true,tipo:partida.tipo,marca:partida.marca,modelo:partida.modelo,ano:new Date().getUTCFullYear()+1,version:'DEMO',cantidad:partida.cantidad,costoMSMS:partida.costo,utilidadDeseada:partida.utilidad});
  cotizacion.fechaCotizacion=isoDay(0);
  cotizacion.condicionesComerciales='Cotización independiente ficticia para Preview.';
  return {id,sociedad,clienteNombre,clienteNotas:'Solo demostración',cotizacion,createdBy,createdAt:isoStamp(-2),updatedAt:isoStamp(-1),linkedProjectId:null,history:[]};
}

function project(id,name,company,extra={}) {
  return {
    id,name,dependencia:'Cliente ficticio',nivelGobierno:'',municipio:'Ciudad Demo',
    company,empresaLicitante:company,numLicitacion:'',status:'preparacion',tipoProcedimiento:'',
    productType:'Patrullas y vehículos',responsable:'Santiago',montoEstimado:0,probability:60,
    description:'Datos ficticios — preview aislado',observaciones:'No corresponde a una operación real.',
    fechaPublicacion:isoDay(-10),fechaAclaraciones:isoDay(4),fechaPropuesta:isoDay(12),fechaFallo:isoDay(25),fechaContrato:'',
    clienteEmpresaId:'',clienteRfc:'',clienteDomicilio:'Ciudad Demo',clienteCorreo:'cliente@demo.local',clienteTelefono:'0000000000',
    notes:[],activity:[{tipo:'actualización',author:'Sistema demo',date:isoStamp(-2)}],preguntas:[],docs:[],preparation:{},
    alertasDescartadas:[],firmas:[],ordenesCompra:[],folioProyecto:id.toUpperCase(),tipoOperacion:'Licitación pública',
    ...extra
  };
}

function oldFirma(id,title,status,responsable,age,extra={}) {
  const p=DEMO_PROFILES.find(x=>x.name===responsable);
  return {
    id,tipo:'documento',titulo:title,folio:id.toUpperCase(),estatus:status,
    responsable:{nombre:responsable,email:p?.email||''},responsableNombre:responsable,
    fechaCreacion:isoDay(-age),historial:[],...extra
  };
}

function inbox(id,type,status,createdBy,assignedTo,projectId,extra={}) {
  return {
    id,workspace_id:DEMO_WORKSPACE_ID,project_id:projectId||null,type,status,
    title:extra.title||'Asunto ficticio',message:'Solo demostración',
    created_by:createdBy,assigned_to:assignedTo||null,
    created_at:extra.created_at||isoStamp(-2),updated_at:extra.updated_at||extra.created_at||isoStamp(-2),
    seen_by_admin_at:null,seen_by_creator_at:null,history:[],
    data:{prioridad:extra.prioridad||'media',accionSolicitada:extra.accionSolicitada||'',source:'demo',...(extra.data||{})}
  };
}

export function createInitialDemoState() {
  const broking=project('demo-broking-01','BROKING — Propuesta próxima','BROKING',{
    responsable:'Eduardo',dependencia:'Municipio Ficticio Norte',numLicitacion:'DEMO-LPN-001',
    status:'preparacion',fechaAclaraciones:isoDay(-1),fechaPropuesta:isoDay(2),fechaFallo:isoDay(18),
    montoEstimado:2450000,cotizacion:quote('BRO-COT-01',{tipo:'SUV demo',marca:'Marca Norte',modelo:'NX',cantidad:4,costo:390000,techo:455000})
  });
  const sathri=project('demo-sathri-01','SATHRI — Expediente pendiente','SATHRI',{
    responsable:'Victoria',dependencia:'Organismo Ficticio Centro',numLicitacion:'DEMO-LP-002',
    status:'entrega',fechaAclaraciones:isoDay(-20),fechaPropuesta:isoDay(-12),fechaFallo:isoDay(-5),fechaContrato:isoDay(-2),
    montoEstimado:1780000,cotizacion:quote('SAT-COT-01',{tipo:'Sedán demo',marca:'Marca Centro',modelo:'C1',cantidad:5,costo:250000,techo:305000}),
    docs:[{id:'sat-bases',name:'Bases demo',category:'Bases',date:isoDay(-30)}]
  });
  const delta=project('demo-delta-01','Operadora Delta — Firma antigua','BROKING',{
    responsable:'Mauricio',dependencia:'Operadora Delta — cliente ficticio',numLicitacion:'DEMO-COMPLEJO-003',
    status:'evaluacion',fechaAclaraciones:isoDay(-15),fechaPropuesta:isoDay(-9),fechaFallo:isoDay(5),montoEstimado:6850000,
    cotizacion:quote('DELTA-COT-01',{tipo:'Pickup demo',marca:'Marca Delta',modelo:'D-Pro',cantidad:10,costo:410000,techo:505000}),
    firmas:[oldFirma('demo-firma-old','Convenio demo','en_firma','Mauricio',8)],
    preguntas:[{id:'demo-preg-1',pregunta:'¿Entrega parcial permitida?',respuesta:'Sí, escenario ficticio.'}]
  });
  const privada=project('demo-privada-01','Venta privada sencilla','SATHRI',{
    responsable:'Victoria',dependencia:'Cliente Privado Demo',tipoOperacion:'Venta privada',status:'prospecto',
    fechaPublicacion:'',fechaAclaraciones:'',fechaPropuesta:isoDay(8),fechaFallo:'',montoEstimado:620000,
    cotizacion:quote('PRIV-COT-01',{tipo:'Hatchback demo',marca:'Marca Sur',modelo:'S2',cantidad:2,costo:230000,techo:285000})
  });
  const stalled=project('demo-stalled-01','BROKING — Fecha vencida sin avance','BROKING',{
    responsable:'Mauricio',tipoOperacion:'Compra interna',status:'preparacion',fechaAclaraciones:isoDay(-8),fechaPropuesta:isoDay(-2),fechaFallo:isoDay(12),
    activity:[{tipo:'nota',author:'Mauricio',date:isoStamp(-20)}],montoEstimado:1320000
  });
  const noActivity=project('demo-noactivity-01','SATHRI — Sin actividad fechada','SATHRI',{
    responsable:'Victoria',tipoOperacion:'',status:'analisis',fechaAclaraciones:isoDay(12),fechaPropuesta:isoDay(20),activity:[],montoEstimado:880000
  });
  const billing=project('demo-billing-01','BROKING — Facturado por cobrar','BROKING',{
    responsable:'Eduardo',tipoOperacion:'Compra interna',status:'facturado',fechaAclaraciones:isoDay(-45),fechaPropuesta:isoDay(-35),fechaFallo:isoDay(-25),fechaContrato:isoDay(-18),
    finance2027:{contractValue:{subtotal:2800000},cashEvents:[
      {id:'synthetic-deposit',type:'cobro',realSubtotal:700000,realDate:isoDay(-3)},
      {id:'synthetic-payment',type:'pago',realSubtotal:450000,realDate:isoDay(-9),obligationRef:'demo-oc-billing'}
    ]},
    ordenesCompra:[{id:'demo-oc-billing',folio:'OC-SIM-040',fecha:isoDay(-16),ocStateV2:'confirmada',proveedor:'Proveedor ficticio',
      partidas:[{id:'synthetic-line',descripcion:'Equipo de demostración',cantidad:5,precioUnit:310000,ivaBasis:'mas_iva'}]}],
    docs:[{id:'bill-fact',name:'Factura demo',category:'Facturas',date:isoDay(-5)}],montoEstimado:3100000
  });
  const unclassified=project('demo-unclassified-01','Registro sin clasificar','Operadora Ficticia',{
    empresaLicitante:'',responsable:'Santiago',tipoOperacion:'Otro',status:'analisis',fechaAclaraciones:isoDay(7),fechaPropuesta:isoDay(16),montoEstimado:950000
  });
  const ocProject=project('demo-oc-01','SATHRI — OC en firma','SATHRI',{
    responsable:'Eduardo',status:'contrato',fechaAclaraciones:isoDay(-25),fechaPropuesta:isoDay(-18),fechaFallo:isoDay(-10),fechaContrato:isoDay(-6),
    ordenesCompra:[{id:'demo-oc-old',folio:'OC-DEMO-001',fecha:isoDay(-8),requiereFirma:true,estadoOperativo:'emitida',proveedor:'Proveedor Demo',partidas:[]}],
    montoEstimado:1450000
  });
  const projects=[broking,sathri,delta,privada,stalled,noActivity,billing,unclassified,ocProject];

  const AWARDED_DEMO=new Set(['ganada','contrato','entrega','facturado']);
  const vehicles=Array.from({length:20},(_,i)=>{
    const p=projects[i%projects.length],n=String(i+1).padStart(2,'0');
    return {id:'demo-veh-'+n,projectId:p.id,vin:'DEMO-VIN-'+n,marca:['Marca Norte','Marca Centro','Marca Delta','Marca Sur'][i%4],
      modelo:'Modelo '+String.fromCharCode(65+(i%4)),ano:new Date().getUTCFullYear()+1,version:'DEMO',color:['Blanco','Gris','Azul','Negro'][i%4],
      status:i<6?'disponible':(i<14?'asignado':'en preparación'),placas:'DEMO-'+n,precioUnitario:300000+i*5000,
      precioTotal:300000+i*5000,facturaAgencia:null,
      actaEntrega:AWARDED_DEMO.has(p.status)&&i%2===0?{fechaEntrega:isoDay(-1)}:null,
      notas:'Unidad ficticia para preview aislado.'};
  });

  const companies=[
    {id:'demo-company-broking',name:'BROKING',razonSocial:'BROKING — PERFIL DEMO',rfc:'BDE270101AA1',domicilio:'Dirección ficticia',correo:'broking@demo.local',telefono:'0000000000',
      baseDocs:[{id:'opinion_sat',name:'Opinión SAT demo',category:'Fiscal',status:'guardado',uploadDate:isoDay(-20),expirationDate:isoDay(10),notes:'Ficticio'}]},
    {id:'demo-company-sathri',name:'SATHRI',razonSocial:'SATHRI — PERFIL DEMO',rfc:'SDE270101AA2',domicilio:'Dirección ficticia',correo:'sathri@demo.local',telefono:'0000000000',
      baseDocs:[{id:'csf',name:'Constancia fiscal demo',category:'Fiscal',status:'guardado',uploadDate:isoDay(-40),expirationDate:isoDay(-3),notes:'Ficticio'}]}
  ];

  const inboxItems=[
    inbox('demo-decision-santiago','aprobar_precio','pendiente','eduardo@demo.local','santiago@demo.local',broking.id,{prioridad:'urgente',accionSolicitada:'aprobar',title:'Aprobar precio — BROKING demo'}),
    inbox('demo-decision-thiago','revisar_documento','pendiente','victoria@demo.local','thiago@demo.local',sathri.id,{prioridad:'alta',accionSolicitada:'revisar',title:'Revisar documento — SATHRI demo'}),
    inbox('demo-decision-mau','aprobar_factura_proveedor','pendiente','mauricio@demo.local','mau@demo.local',billing.id,{prioridad:'alta',accionSolicitada:'confirmar',title:'Confirmar factura proveedor — demo'}),
    inbox('demo-decision-eduardo','revisar_documento','pendiente','santiago@demo.local','eduardo@demo.local',ocProject.id,{prioridad:'media',accionSolicitada:'revisar',title:'Revisar expediente — Eduardo'}),
    inbox('demo-decision-mauricio','cotizacion_revision','pendiente','thiago@demo.local','mauricio@demo.local',delta.id,{prioridad:'media',accionSolicitada:'revisar',title:'Revisar cotización — Mauricio'}),
    inbox('demo-decision-victoria','duda_admin','pendiente','mau@demo.local','victoria@demo.local',privada.id,{prioridad:'baja',accionSolicitada:'confirmar',title:'Confirmar dato — Victoria'}),
    inbox('demo-stalled-inbox','cambios_solicitados','cambios_solicitados','eduardo@demo.local','mauricio@demo.local',stalled.id,{prioridad:'alta',accionSolicitada:'corregir',title:'Cambios solicitados sin movimiento',created_at:isoStamp(-9),updated_at:isoStamp(-7)}),
    inbox('demo-firma-oc','firma_documento','pendiente','santiago@demo.local','thiago@demo.local',ocProject.id,{prioridad:'alta',accionSolicitada:'firmar',title:'Firma OC-DEMO-001',created_at:isoStamp(-8),updated_at:isoStamp(-8),data:{firmaStatus:'pendiente_firma',ocId:'demo-oc-old',documentoFolio:'OC-DEMO-001',firmanteEmail:'thiago@demo.local'}}),
    inbox('demo-firma-final','firma_documento','en_revision','victoria@demo.local','santiago@demo.local',sathri.id,{prioridad:'media',accionSolicitada:'revisar',title:'Visto final documento demo',created_at:isoStamp(-3),data:{firmaStatus:'firmado',documentoFolio:'DOC-DEMO-9',firmanteEmail:'santiago@demo.local'}})
  ];

  // Iteración 2: cinco bandejas visibles para cada uno de los seis perfiles.
  // Todos los actores, correos, proyectos y fechas son ficticios.
  const queueProjects=[broking,sathri,delta,privada,stalled,noActivity,billing,unclassified,ocProject];
  DEMO_PROFILES.forEach((profile,idx)=>{
    const next=DEMO_PROFILES[(idx+1)%DEMO_PROFILES.length];
    const next2=DEMO_PROFILES[(idx+2)%DEMO_PROFILES.length];
    const p=queueProjects[idx%queueProjects.length];
    const slug=profile.id.replace('demo-','');
    inboxItems.push(
      inbox('demo-q-auth-'+slug,'aprobar_precio','pendiente',next.email,profile.email,p.id,{prioridad:'alta',accionSolicitada:'aprobar',title:'Autorizar — '+profile.name,data:{dueDate:isoDay(3)}}),
      inbox('demo-q-review-'+slug,'revisar_documento','pendiente',next.email,profile.email,p.id,{prioridad:'media',accionSolicitada:'revisar',title:'Revisar — '+profile.name,data:{dueDate:isoDay(6)}}),
      inbox('demo-q-do-'+slug,'otro','pendiente',next.email,profile.email,p.id,{prioridad:'media',accionSolicitada:'corregir',title:'Hacer — '+profile.name}),
      inbox('demo-q-wait-'+slug,'otro','en_revision',profile.email,next.email,p.id,{prioridad:'media',title:'Esperando respuesta — '+profile.name,created_at:isoStamp(-4),updated_at:isoStamp(-1)}),
      inbox('demo-q-delegated-'+slug,'otro','pendiente',profile.email,next2.email,p.id,{prioridad:'baja',title:'Delegado — '+profile.name,created_at:isoStamp(-2),updated_at:isoStamp(-2)})
    );
  });

  const {standaloneQuotes,quoteVersions}=applyCommercialFixtures2027({
    standaloneQuote,clone,isoStamp,inbox,broking,delta,sathri,companies,inboxItems
  });

  const config=clone(DEFAULT_CONFIG);
  // Estado VIVO posterior al congelamiento: deliberadamente distinto al snapshot.
  config.customProducts=[{
    id:'demo-catalog-versionado',cat:'Demo',nom:'Equipo vivo MODIFICADO',desc:'Descripción cambiada después de congelar',
    photo:'data:image/png;base64,TkVXX0ZPVE8=',vis:true,price:99999
  }];
  config.proveedores=[]; config.equipo=[]; config.notif={...(config.notif||{}),lastReminderSent:isoDay(0).slice(0,7)};
  const brokingCompany=companies.find(c=>c.name==='BROKING');
  if(brokingCompany){
    brokingCompany.nombreComercial='BROKING DEMO VIVO MODIFICADO';
    brokingCompany.address='Dirección viva cambiada después de congelar';
  }

  applyProjectFixtures2027({projects,vehicles,companies,inboxItems,config,helpers:{clone,isoDay,isoStamp}});
  applyInventoryFixtures2027({projects,vehicles,companies,inboxItems,config,helpers:{clone,isoDay,isoStamp}});
  applySupplyFixtures2027({projects,vehicles,companies,inboxItems,config,helpers:{clone,isoDay,isoStamp}});

  return {
    version:DEMO_STATE_VERSION,meta:{activeProfileId:DEMO_DEFAULT_PROFILE_ID,mailLog:[],aiLog:[]},
    tables:{
      projects:projects.map(data=>({id:data.id,user_id:DEMO_WORKSPACE_ID,data,updated_at:isoStamp(0)})),
      vehicles:vehicles.map(data=>({id:data.id,user_id:DEMO_WORKSPACE_ID,project_id:data.projectId,data,updated_at:isoStamp(0)})),
      companies:companies.map(data=>({id:data.id,user_id:DEMO_WORKSPACE_ID,data,updated_at:isoStamp(0)})),
      config:[{user_id:DEMO_WORKSPACE_ID,data:config,updated_at:isoStamp(0)}],audit_log:[],project_financials:[],
      user_profiles:DEMO_PROFILES.map(p=>({...p,created_at:isoStamp(-30)})),inbox_items:inboxItems,
      quotes_standalone:standaloneQuotes,
      quote_versions:quoteVersions
    }
  };
}
