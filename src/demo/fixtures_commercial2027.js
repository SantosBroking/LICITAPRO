// LP-2027-PKG-01 — fixtures propiedad de DEV-003D.
import { buildFrozenVersion2027 } from '../lib/quote_version_model2027.js';

export function applyCommercialFixtures2027(ctx){
  const {standaloneQuote,clone,isoStamp,inbox,broking,delta,sathri,companies,inboxItems}=ctx;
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
  return {standaloneQuotes,quoteVersions};
}
