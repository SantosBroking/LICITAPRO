// LP-2027-DEV-001 — datos ficticios, construidos por código.
import { newCotizacion } from '../lib/calc.js';
import { DEFAULT_CONFIG } from '../lib/constants.js';
import { DEMO_PROFILES, DEMO_DEFAULT_PROFILE_ID } from './profiles.js';

export const DEMO_WORKSPACE_ID = 'demo-workspace-lp2027';

const clone = (v) => JSON.parse(JSON.stringify(v));
const stamp = '2027-01-15T12:00:00.000Z';

function quote(folio, { tipo, marca, modelo, cantidad, costo, techo }) {
  const q = newCotizacion(folio);
  const p = q.partidas[0];
  Object.assign(p, {
    activo:true, tipo, marca, modelo, ano:2027, version:'DEMO',
    cantidad, costoMSMS:costo, techo, utilidadDeseada:Math.max(0, techo - costo),
  });
  q.fechaCotizacion = '2027-01-15';
  q.condicionesComerciales = 'Escenario ficticio para validación de preview.';
  q.agenciaProveedor = 'Proveedor Demo';
  return q;
}

function project(id, name, company, extra={}) {
  return {
    id, name, dependencia:'Cliente ficticio', nivelGobierno:'',
    municipio:'Ciudad Demo', company, empresaLicitante:company,
    numLicitacion:'', status:'preparacion', tipoProcedimiento:'',
    productType:'Patrullas y vehículos', responsable:'Santiago',
    montoEstimado:0, probability:60, description:'Datos ficticios — preview aislado',
    observaciones:'No corresponde a una operación real.',
    fechaPublicacion:'2027-01-10', fechaAclaraciones:'2027-01-20',
    fechaPropuesta:'2027-02-05', fechaFallo:'2027-02-20', fechaContrato:'',
    clienteEmpresaId:'', clienteRfc:'', clienteDomicilio:'Ciudad Demo',
    clienteCorreo:'cliente@demo.local', clienteTelefono:'0000000000',
    notes:[], activity:[], preguntas:[], docs:[], preparation:{},
    folioProyecto:id.toUpperCase(), tipoOperacion:'Licitación pública',
    ...extra,
  };
}

export function createInitialDemoState() {
  const broking = project('demo-broking-01','BROKING — Escenario base','BROKING',{
    dependencia:'Municipio Ficticio Norte',
    numLicitacion:'DEMO-LPN-001-2027',
    montoEstimado:2450000,
    cotizacion:quote('BRO-2027-COT-01',{tipo:'SUV demo',marca:'Marca Norte',modelo:'NX',cantidad:4,costo:390000,techo:455000}),
  });
  const sathri = project('demo-sathri-01','SATHRI — Escenario base','SATHRI',{
    dependencia:'Organismo Ficticio Centro',
    numLicitacion:'DEMO-LP-002-2027',
    montoEstimado:1780000,
    cotizacion:quote('SAT-2027-COT-01',{tipo:'Sedán demo',marca:'Marca Centro',modelo:'C1',cantidad:5,costo:250000,techo:305000}),
  });
  const delta = project('demo-delta-01','Operadora Delta','BROKING',{
    dependencia:'Operadora Delta — cliente ficticio',
    numLicitacion:'DEMO-COMPLEJO-003-2027',
    status:'evaluacion', probability:75, montoEstimado:6850000,
    cotizacion:quote('DELTA-2027-COT-01',{tipo:'Pickup demo',marca:'Marca Delta',modelo:'D-Pro',cantidad:10,costo:410000,techo:505000}),
    preguntas:[
      { id:'demo-preg-1', pregunta:'¿Entrega parcial permitida?', respuesta:'Sí, escenario ficticio.' },
      { id:'demo-preg-2', pregunta:'¿Se requiere garantía?', respuesta:'Solo para demostrar la interfaz.' },
    ],
  });
  const privada = project('demo-privada-01','Venta privada sencilla','SATHRI',{
    dependencia:'Cliente Privado Demo', tipoOperacion:'Venta privada',
    status:'prospecto', probability:50, montoEstimado:620000,
    fechaPublicacion:'', fechaAclaraciones:'', fechaPropuesta:'2027-01-25',
    fechaFallo:'', numLicitacion:'',
    cotizacion:quote('PRIV-2027-COT-01',{tipo:'Hatchback demo',marca:'Marca Sur',modelo:'S2',cantidad:2,costo:230000,techo:285000}),
  });
  const projects=[broking,sathri,delta,privada];

  const vehicles = Array.from({length:20},(_,i)=>{
    const p=projects[i%projects.length];
    const n=String(i+1).padStart(2,'0');
    return {
      id:'demo-veh-'+n, projectId:p.id, vin:'DEMO-VIN-'+n,
      marca:['Marca Norte','Marca Centro','Marca Delta','Marca Sur'][i%4],
      modelo:'Modelo '+String.fromCharCode(65+(i%4)), ano:2027,
      version:'DEMO', color:['Blanco','Gris','Azul','Negro'][i%4],
      status:i<6?'disponible':(i<14?'asignado':'en preparación'),
      placas:'DEMO-'+n, precioUnitario:300000+(i*5000),
      precioTotal:300000+(i*5000), facturaAgencia:null,
      notas:'Unidad completamente ficticia para preview aislado.',
    };
  });

  const companies=[
    { id:'demo-company-broking', name:'BROKING', razonSocial:'BROKING — PERFIL DEMO', rfc:'BDE270101AA1', domicilio:'Dirección ficticia', correo:'broking@demo.local', telefono:'0000000000', docs:[] },
    { id:'demo-company-sathri', name:'SATHRI', razonSocial:'SATHRI — PERFIL DEMO', rfc:'SDE270101AA2', domicilio:'Dirección ficticia', correo:'sathri@demo.local', telefono:'0000000000', docs:[] },
  ];

  const config = clone(DEFAULT_CONFIG);
  config.proveedores = [];
  config.equipo = [];
  config.notif = { ...(config.notif||{}), lastReminderSent:'2027-01' };

  const inbox=[
    { id:'demo-inbox-1', workspace_id:DEMO_WORKSPACE_ID, type:'revision', status:'pendiente', created_by:'eduardo@demo.local', created_at:stamp, seen_by_admin_at:null, seen_by_creator_at:stamp, data:{ proyectoNombre:'Operadora Delta', prioridad:'alta', accionSolicitada:'Revisar cotización', source:'demo' } },
    { id:'demo-inbox-2', workspace_id:DEMO_WORKSPACE_ID, type:'firma_documento', status:'pendiente', created_by:'victoria@demo.local', created_at:'2027-01-14T11:00:00.000Z', seen_by_admin_at:stamp, seen_by_creator_at:null, data:{ proyectoNombre:'SATHRI — Escenario base', prioridad:'media', accionSolicitada:'Validar documento ficticio', source:'demo', firmaStatus:'pendiente' } },
  ];

  return {
    version:1,
    meta:{ activeProfileId:DEMO_DEFAULT_PROFILE_ID, mailLog:[], aiLog:[] },
    tables:{
      projects:projects.map(data=>({id:data.id,user_id:DEMO_WORKSPACE_ID,data,updated_at:stamp})),
      vehicles:vehicles.map(data=>({id:data.id,user_id:DEMO_WORKSPACE_ID,project_id:data.projectId,data,updated_at:stamp})),
      companies:companies.map(data=>({id:data.id,user_id:DEMO_WORKSPACE_ID,data,updated_at:stamp})),
      config:[{user_id:DEMO_WORKSPACE_ID,data:config,updated_at:stamp}],
      audit_log:[],
      project_financials:[],
      user_profiles:DEMO_PROFILES.map(p=>({...p,created_at:stamp})),
      inbox_items:inbox,
    },
  };
}
