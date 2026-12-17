// LP-2027-DEV-007 — consulta de expediente corporativo; no cura ni interpreta.
import {h} from '../lib/core.js';
import {sourceFromProjectDoc2027,isSensitiveDocumentRef2027} from '../lib/doc_sources2027.js';

const MASTER_IDS=['acta','poder','csf','opinion_sat','dom_fiscal'];
const labelSource=s=>s.kind==='storage'?'Storage':s.kind==='drive'?'Drive (fixture)':s.kind==='legacy_base64'?'Legacy base64':'PDF generado';

export default function CorporateDocs2027({companies=[],sociedad,manifest={}}){
 const company=(companies||[]).find(c=>[c.name,c.nombreComercial,c.id].filter(Boolean).some(x=>String(x).toUpperCase()===String(sociedad||'').toUpperCase()));
 const docs=(company?.baseDocs||[]).filter(d=>MASTER_IDS.includes(d.id)||['Legal','Fiscal','Laboral'].includes(d.category));
 const mark=manifest?.[sociedad]||null;
 return h('div',{className:'card',style:{marginBottom:12}},
  h('div',{style:{fontSize:13,fontWeight:700}},'Expediente corporativo · '+(sociedad||'Sociedad no identificada')),
  h('div',{style:{fontSize:10,color:'var(--t2)',margin:'4px 0 10px'}},'LicitaPro referencia; Corporate Office conserva la curación institucional.'),
  h('div',{style:{fontSize:10,fontWeight:600,marginBottom:8}},mark?.label||'Aprobado por Corporate Office: no registrado'),
  docs.length?docs.map(d=>{
    const sensitive=isSensitiveDocumentRef2027(d),src=sourceFromProjectDoc2027({...d,fileUrl:d.fileData||d.fileUrl},sociedad);
    return h('div',{key:d.id||d.name,style:{padding:'9px 0',borderTop:'1px solid var(--b2)',fontSize:11}},
      h('strong',null,d.name||d.id),
      h('div',{style:{color:'var(--t2)',marginTop:2}},labelSource(src)+' · Vigencia: '+(d.expirationDate||'No registrada')),
      d.id==='poder'&&h('div',{style:{marginTop:3,fontWeight:600}},'Documentación de representación identificada: '+(sensitive?'no':(d.fileData||d.fileUrl?'sí':'no'))),
      sensitive&&h('div',{style:{color:'var(--red)',fontWeight:700,marginTop:3}},'Referencia sensible bloqueada; contenido no mostrado')
    );
  }):h('div',{style:{fontSize:11,color:'var(--t3)'}},'No hay documentos corporativos disponibles en esta fuente.')
 );
}
