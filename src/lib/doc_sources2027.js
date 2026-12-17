// LP-2027-DEV-007 — abstracción de fuente documental.
// No descarga contenido. Drive solo puede llegar desde fixtures en Preview.
import {getDocumentSource} from './docs_contracts2027.js';

const SENSITIVE_EXT_RE=/\.(key|req|pfx|p12)$/i;
const SENSITIVE_NAME_RE=/(password|passwd|contrase(?:n|ñ)a|private[-_ ]?key|secret)/i;

export function isSensitiveDocumentRef2027(ref={}){
 const name=String(ref.fileName||ref.name||ref.path||ref.id||'');
 return SENSITIVE_EXT_RE.test(name)||SENSITIVE_NAME_RE.test(name);
}

export function sourceFromProjectDoc2027(doc={},sociedad=null){
 if(isSensitiveDocumentRef2027(doc)) return getDocumentSource({
   kind:doc.fileId?'drive':doc.fileUrl?.startsWith('data:')?'legacy_base64':'storage',
   id:doc.fileId||doc.id||doc.fileUrl||null,sociedad,accessible:false,
   accessibilityReason:'Referencia sensible bloqueada'
 });
 if(doc.fileId) return getDocumentSource({kind:'drive',fileId:doc.fileId,sociedad,accessible:doc.accessible??'no_verificado',openUrl:doc.openUrl||null,accessibilityReason:doc.accessibilityReason});
 if(String(doc.fileUrl||doc.fileData||'').startsWith('data:')) return getDocumentSource({kind:'legacy_base64',id:doc.id||null,sociedad,accessible:true,openUrl:null});
 if(doc.generatedPdf||doc.pdfHtml) return getDocumentSource({kind:'pdf_generado',id:doc.id||null,sociedad,accessible:true,openUrl:null});
 return getDocumentSource({kind:'storage',id:doc.id||doc.fileUrl||null,sociedad,accessible:doc.fileUrl?true:'no_verificado',openUrl:doc.fileUrl||null});
}

export function assertLinkableDocument2027(ref={}){
 if(isSensitiveDocumentRef2027(ref)) throw new Error('Referencia sensible bloqueada: no se puede vincular ni abrir');
 return true;
}
