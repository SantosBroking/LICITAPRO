// LP-2027-DEV-002 — datos 100% ficticios, con fechas relativas al día de apertura.
import { newCotizacion } from '../lib/calc.js';
import { DEFAULT_CONFIG } from '../lib/constants.js';
import { DEMO_PROFILES, DEMO_DEFAULT_PROFILE_ID } from './profiles.js';
import { buildFrozenVersion2027 } from '../lib/quote_version_model2027.js';

export const DEMO_WORKSPACE_ID='demo-workspace-lp2027';
export const DEMO_STATE_VERSION=8;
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

  const standaloneQuotes=[
    standaloneQuote('demo-standalone-broking','BROKING','Cliente independiente BROKING','santiago@demo.local',{tipo:'SUV demo',marca:'Marca Norte',modelo:'Q1',cantidad:2,costo:350000,utilidad:55000}),
    standaloneQuote('demo-standalone-sathri','SATHRI','Cliente independiente SATHRI','thiago@demo.local',{tipo:'Sedán demo',marca:'Marca Centro',modelo:'Q2',cantidad:3,costo:245000,utilidad:42000}),
  ];

  // DEV-003B: identidad estable y versiones congeladas 100% ficticias.
  const standaloneBroking=standaloneQuotes[0];
  standaloneBroking.cotizacion.quoteUid='11111111-1111-4111-8111-111111111111';
  standaloneBroking.cotizacion.equipo=[{
    id:'eq-demo-versionado',productoId:'demo-catalog-versionado',nombre:'Equipo congelado original',
    descripcion:'Descripción original al congelar',marca:'Demo',modelo:'OLD',usar:true,vis:true,
    costoConIVA:11600,llevaIVA:true,cnts:[1,0,0,0,0],cantidadGlobal:0
  }];

  const companyAtFreeze={name:'BROKING',nombreComercial:'BROKING DEMO ORIGINAL',rfc:'BDE270101AA1',address:'Dirección original congelada'};
  const catalogAtFreeze={id:'demo-catalog-versionado',cat:'Demo',nom:'Equipo congelado original',desc:'Descripción original al congelar',photo:'data:image/png;base64,T0xEX0ZPVE8=',vis:true,price:11600};
  const frozenContext={
    companyObj:clone(companyAtFreeze),
    config:{empresa:{nombreComercial:'BROKING DEMO ORIGINAL'},customProducts:[clone(catalogAtFreeze)],kits:{}},
    catalogEntries:[clone(catalogAtFreeze)]
  };

  const v1Cot=clone(standaloneBroking.cotizacion);
  const standaloneV1=buildFrozenVersion2027({
    cot:v1Cot,number:1,frozenAt:isoStamp(-6),frozenBy:'santiago@demo.local',basedOn:null,note:'Versión inicial demo',
    pdfContext:frozenContext,
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>V1 — BROKING DEMO ORIGINAL</h1><p>Equipo congelado original · OLD</p><p>Foto: OLD_FOTO</p></body></html>'
  });

  const v2Cot=clone(v1Cot);
  v2Cot.basedOn=1;
  v2Cot.partidas[0].cantidad=3;
  v2Cot.condicionesComerciales='Condiciones congeladas V2 — escenario ficticio.';
  const standaloneV2=buildFrozenVersion2027({
    cot:v2Cot,number:2,frozenAt:isoStamp(-4),frozenBy:'santiago@demo.local',basedOn:1,note:'Ajuste de cantidad demo',
    pdfContext:frozenContext,
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>V2 — BROKING DEMO ORIGINAL</h1><p>Equipo congelado original · OLD</p><p>Foto: OLD_FOTO</p></body></html>'
  });

  // Borrador actual con cambios todavía no congelados.
  standaloneBroking.cotizacion=clone(v2Cot);
  standaloneBroking.cotizacion.version='BORRADOR';
  standaloneBroking.cotizacion.partidas[0].cantidad=4;
  standaloneBroking.cotizacion.condicionesComerciales='Cambio de borrador posterior a V2 — todavía no congelado.';
  standaloneBroking.updatedAt=isoStamp(-1);

  // Cotización vinculada a proyecto con V1 congelada.
  broking.cotizacion.quoteUid='33333333-3333-4333-8333-333333333333';
  const projectV1=buildFrozenVersion2027({
    cot:broking.cotizacion,number:1,frozenAt:isoStamp(-3),frozenBy:'mau@demo.local',basedOn:null,note:'Versión de proyecto demo',
    pdfContext:{companyObj:clone(companyAtFreeze),config:{empresa:{},customProducts:[],kits:{}},catalogEntries:[]},
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>V1 — proyecto BROKING congelado</h1></body></html>'
  });

  // DEV-003C: versiones de licitaciones B/C para probar ciclos DF-001.
  delta.cotizacion.quoteUid='55555555-5555-4555-8555-555555555555';
  const deltaV1=buildFrozenVersion2027({
    cot:delta.cotizacion,number:1,frozenAt:isoStamp(-9),frozenBy:'mau@demo.local',basedOn:null,note:'B — primera candidata',
    pdfContext:{companyObj:clone(companyAtFreeze),config:{empresa:{},customProducts:[],kits:{}},catalogEntries:[]},
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>Licitación B · V1</h1></body></html>'
  });
  const deltaV2Cot=clone(delta.cotizacion); deltaV2Cot.basedOn=1; deltaV2Cot.partidas[0].cantidad=11;
  const deltaV2=buildFrozenVersion2027({
    cot:deltaV2Cot,number:2,frozenAt:isoStamp(-6),frozenBy:'mau@demo.local',basedOn:1,note:'B — corrección posterior',
    pdfContext:{companyObj:clone(companyAtFreeze),config:{empresa:{},customProducts:[],kits:{}},catalogEntries:[]},
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>Licitación B · V2</h1></body></html>'
  });
  delta.cotizacion=clone(deltaV2Cot); delta.cotizacion.version='BORRADOR';

  sathri.cotizacion.quoteUid='66666666-6666-4666-8666-666666666666';
  const sathriV1=buildFrozenVersion2027({
    cot:sathri.cotizacion,number:1,frozenAt:isoStamp(-10),frozenBy:'santiago@demo.local',basedOn:null,note:'C — histórico',
    pdfContext:{companyObj:null,config:{empresa:{},customProducts:[],kits:{}},catalogEntries:[]},
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>Licitación C · V1</h1></body></html>'
  });
  const sathriV2Cot=clone(sathri.cotizacion); sathriV2Cot.basedOn=1; sathriV2Cot.partidas[0].cantidad=6;
  const sathriV2=buildFrozenVersion2027({
    cot:sathriV2Cot,number:2,frozenAt:isoStamp(-7),frozenBy:'santiago@demo.local',basedOn:1,note:'C — ciclo luego sustituido',
    pdfContext:{companyObj:null,config:{empresa:{},customProducts:[],kits:{}},catalogEntries:[]},
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>Licitación C · V2</h1></body></html>'
  });
  const sathriV3Cot=clone(sathriV2Cot); sathriV3Cot.basedOn=2; sathriV3Cot.partidas[0].cantidad=7;
  const sathriV3=buildFrozenVersion2027({
    cot:sathriV3Cot,number:3,frozenAt:isoStamp(-4),frozenBy:'santiago@demo.local',basedOn:2,note:'C — autorizada y presentada',
    pdfContext:{companyObj:null,config:{empresa:{},customProducts:[],kits:{}},catalogEntries:[]},
    pdfClienteHtml:'<!DOCTYPE html><html><body><h1>Licitación C · V3 AUTORIZADA</h1></body></html>'
  });
  sathri.cotizacion=clone(sathriV3Cot); sathri.cotizacion.version='BORRADOR';

  const quoteVersions=[standaloneV1,standaloneV2,projectV1,deltaV1,deltaV2,sathriV1,sathriV2,sathriV3];

  const authData=(project,version,cycleId,start)=>({
    proyectoNombre:project.name,sociedad:project.company||'',folio:version.snapshot.cot.folio||project.numLicitacion||'',
    quoteUid:version.quoteUid,versionNumber:version.number,versionIntegrity:version.integrity,frozenAt:version.frozenAt,
    authorizationCycleId:cycleId,authorizationCycleStartedAt:start,
    ventaTotal:version.snapshot.calc.ventaTotal,ventaSIVA:version.snapshot.calc.ventaSIVA,ivaVenta:version.snapshot.calc.ivaVenta,
    costoTotalCIVA:version.snapshot.calc.costoTotalCIVA,utilBruta:version.snapshot.calc.utilBruta,utilNeta:version.snapshot.calc.utilNeta,
    margen:version.snapshot.calc.margen,margenNeto:version.snapshot.calc.margenNeto,unidades:version.snapshot.calc.unidades,
    missingCostsCount:(version.snapshot.warnings?.missingCosts||[]).length,
    missingCostsLabels:(version.snapshot.warnings?.missingCosts||[]).map(x=>x.name||x.key||'Costo pendiente'),
    source:'df001',accionSolicitada:'aprobar',prioridad:'alta'
  });
  const decided=(item,status,email,name,at,comment='')=>{
    item.status=status; item.updated_at=at;
    item.history=[
      {accion:'creado',por:item.created_by,fecha:item.created_at,comentario:'',versionIntegrity:item.data?.versionIntegrity??null},
      {accion:status,por:email,nombre:name,fecha:at,comentario:comment,versionIntegrity:item.data?.versionIntegrity??null}
    ];
    return item;
  };

  // A — participación pendiente para Santiago.
  inboxItems.push(inbox('demo-df001-a-part','autorizar_participacion','pendiente','mau@demo.local','santiago@demo.local',broking.id,{
    title:'A · Autorizar participación — '+broking.name,created_at:isoStamp(-2),
    data:{source:'df001',accionSolicitada:'aprobar',proyectoNombre:broking.name,sociedad:broking.company,folio:broking.numLicitacion,authorizationCycleStartedAt:isoStamp(-2)}
  }));

  // B — participación autorizada; V1 devuelta por Mau; V2 aprobada por Mau y Santiago, falta Thiago.
  inboxItems.push(decided(inbox('demo-df001-b-part','autorizar_participacion','pendiente','santiago@demo.local','santiago@demo.local',delta.id,{
    title:'B · Participación',created_at:isoStamp(-12),data:{source:'df001',accionSolicitada:'aprobar',proyectoNombre:delta.name,sociedad:delta.company,folio:delta.numLicitacion,authorizationCycleStartedAt:isoStamp(-12)}
  }),'aprobado','santiago@demo.local','Santiago',isoStamp(-11),'Participar'));
  const b1=inbox('demo-df001-b-v1-mau','validar_oferta_financiera','pendiente','santiago@demo.local','mau@demo.local',delta.id,{title:'B · Validar V1',created_at:isoStamp(-8),data:authData(delta,deltaV1,'cycle-b-v1',isoStamp(-8))});
  inboxItems.push(decided(b1,'cambios_solicitados','mau@demo.local','Mau',isoStamp(-7),'Corregir estructura financiera de la oferta.'));
  const b2m=inbox('demo-df001-b-v2-mau','validar_oferta_financiera','pendiente','santiago@demo.local','mau@demo.local',delta.id,{title:'B · Validar V2',created_at:isoStamp(-5),data:authData(delta,deltaV2,'cycle-b-v2',isoStamp(-5))});
  inboxItems.push(decided(b2m,'aprobado','mau@demo.local','Mau',isoStamp(-4),'Validación financiera conforme.'));
  const b2s=inbox('demo-df001-b-v2-santiago','aprobar_oferta','pendiente','mau@demo.local','santiago@demo.local',delta.id,{title:'B · Aprobar V2 — Santiago',created_at:isoStamp(-4),data:authData(delta,deltaV2,'cycle-b-v2',isoStamp(-5))});
  inboxItems.push(decided(b2s,'aprobado','santiago@demo.local','Santiago',isoStamp(-3),'Aprobada.'));
  inboxItems.push(inbox('demo-df001-b-v2-thiago','aprobar_oferta','pendiente','mau@demo.local','thiago@demo.local',delta.id,{title:'B · Aprobar V2 — Thiago',created_at:isoStamp(-4),data:authData(delta,deltaV2,'cycle-b-v2',isoStamp(-5))}));

  // C — V2 pendiente queda sustituida por V3; V3 reúne las tres aprobaciones y ya fue presentada.
  inboxItems.push(decided(inbox('demo-df001-c-part','autorizar_participacion','pendiente','santiago@demo.local','santiago@demo.local',sathri.id,{
    title:'C · Participación',created_at:isoStamp(-13),data:{source:'df001',accionSolicitada:'aprobar',proyectoNombre:sathri.name,sociedad:sathri.company,folio:sathri.numLicitacion,authorizationCycleStartedAt:isoStamp(-13)}
  }),'aprobado','santiago@demo.local','Santiago',isoStamp(-12),'Participar'));
  inboxItems.push(inbox('demo-df001-c-v2-old','validar_oferta_financiera','pendiente','santiago@demo.local','mau@demo.local',sathri.id,{title:'C · Validar V2 — sustituida',created_at:isoStamp(-6),data:authData(sathri,sathriV2,'cycle-c-v2',isoStamp(-6))}));
  const c3m=inbox('demo-df001-c-v3-mau','validar_oferta_financiera','pendiente','santiago@demo.local','mau@demo.local',sathri.id,{title:'C · Validar V3',created_at:isoStamp(-3),data:authData(sathri,sathriV3,'cycle-c-v3',isoStamp(-3))});
  const c3s=inbox('demo-df001-c-v3-santiago','aprobar_oferta','pendiente','mau@demo.local','santiago@demo.local',sathri.id,{title:'C · Aprobar V3 — Santiago',created_at:isoStamp(-2),data:authData(sathri,sathriV3,'cycle-c-v3',isoStamp(-3))});
  const c3t=inbox('demo-df001-c-v3-thiago','aprobar_oferta','pendiente','mau@demo.local','thiago@demo.local',sathri.id,{title:'C · Aprobar V3 — Thiago',created_at:isoStamp(-2),data:authData(sathri,sathriV3,'cycle-c-v3',isoStamp(-3))});
  inboxItems.push(decided(c3m,'aprobado','mau@demo.local','Mau',isoStamp(-2),'Validación financiera conforme.'));
  inboxItems.push(decided(c3s,'aprobado','santiago@demo.local','Santiago',isoStamp(-1),'Aprobada.'));
  inboxItems.push(decided(c3t,'aprobado','thiago@demo.local','Thiago',isoStamp(-1),'Aprobada independientemente.'));
  sathri.activity=[...(sathri.activity||[]),{tipo:'oferta_presentada',quoteUid:sathriV3.quoteUid,versionNumber:3,versionIntegrity:sathriV3.integrity,fecha:isoStamp(0),por:'santiago@demo.local',nombre:'Santiago',nota:'Presentación ficticia ya registrada.'}];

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
