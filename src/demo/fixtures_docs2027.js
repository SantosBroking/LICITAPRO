// LP-2027-DEV-007 — fixtures ficticios; Drive nunca usa red.
export const DOC_SCENARIOS_2027=Object.freeze([1,2,3,4,5,6,7,8,9,16,17]);
export function docsFixtureData2027(){
 const requirements=[
  {id:'req-localizado',subjectId:'demo-broking-01',origin:'bases',description:'Requisito localizado',etapa:'comercial_licitacion',estado:'localizado',changedAt:'2026-12-15T10:00:00-06:00',changedBy:'santiago@demo',documentRef:'doc-storage'},
  {id:'req-validado',subjectId:'demo-broking-01',origin:'bases',description:'Requisito validado',etapa:'contratacion',estado:'validado',changedAt:'2026-12-15T10:01:00-06:00',changedBy:'santiago@demo',validatedBy:'santiago@demo',validatedAt:'2026-12-15T10:01:00-06:00',observation:'Fixture'},
  {id:'req-vencido',subjectId:'demo-broking-01',origin:'corporate_dossier',description:'Documento vencido',etapa:'contratacion',estado:'vencido',vigencia_hasta:'2026-11-01',changedAt:'2026-12-15T10:02:00-06:00',changedBy:'santiago@demo'},
  {id:'req-sin-vigencia',subjectId:'demo-broking-01',origin:'bases',description:'Sin vigencia verificable',etapa:'sin_etapa',estado:'localizado',changedAt:'2026-12-15T10:03:00-06:00',changedBy:'santiago@demo'},
 ];
 const documents=[
  {id:'doc-storage',name:'Bases demo.pdf',category:'Bases',fileUrl:'demo://storage/bases-demo.pdf'},
  {id:'doc-drive-ok',name:'Contrato Drive fixture.pdf',category:'Contrato',fileId:'drive-fixture-ok',accessible:true,openUrl:'https://drive.fixture.invalid/file/ok'},
  {id:'doc-drive-broken',name:'Enlace Drive roto.pdf',category:'Otro',fileId:'drive-fixture-broken',accessible:false,accessibilityReason:'Fixture inaccesible'},
  {id:'doc-sensitive',name:'firma.key',category:'Otro',fileId:'drive-fixture-key',accessible:true},
 ];
 const links=Array.from({length:5},(_,i)=>({source_kind:'storage',source_ref:'factura-demo-5vin',subject_type:'vin',subject_id:'DEMO-VIN-'+(i+1),estado:'vinculado'}));
 return {requirements,documents,links,corporateManifest:{SATHRI:{approved:['acta','poder'],label:'Aprobado por Corporate Office: sí'}}};
}
