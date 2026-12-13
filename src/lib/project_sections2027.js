// LP-2027-DEV-004 — estructura pura de secciones del detalle de proyecto.
import { getAllowedSubTabs,getPermissions } from './permissions.js';

export const PROJECT_SECTIONS_2027=Object.freeze([
  {id:'general',label:'General'},
  {id:'comercial',label:'Comercial'},
  {id:'abastecimiento',label:'Abastecimiento'},
  {id:'ejecucion',label:'Ejecución'},
  {id:'entregas',label:'Entregas'},
  {id:'expediente',label:'Expediente'},
  {id:'economia',label:'Economía'},
]);

export function getAllowedProjectSections2027(user){
  const cot=getAllowedSubTabs('cotizacion',user);
  const op=getAllowedSubTabs('operacion',user);
  const docs=getAllowedSubTabs('docs',user);
  const admin=getPermissions(user).isAdmin;
  return PROJECT_SECTIONS_2027.filter(s=>{
    if(s.id==='general')return true;
    if(s.id==='comercial')return cot.length>0||docs.some(x=>x==='bases'||x==='preguntas');
    if(s.id==='abastecimiento')return docs.includes('documentos');
    if(s.id==='ejecucion'||s.id==='entregas')return op.includes('vehiculos');
    if(s.id==='expediente')return docs.includes('documentos');
    if(s.id==='economia')return admin&&op.some(x=>x==='facturacion'||x==='flujo');
    return false;
  });
}

export function legacyProjectSection2027(tab,{operacionSubTab,docsSubTab}={},user){
  if(tab==='cotizacion')return 'comercial';
  if(tab==='operacion'){
    const st=operacionSubTab||getAllowedSubTabs('operacion',user)[0];
    return st==='facturacion'||st==='flujo'?'economia':'ejecucion';
  }
  if(tab==='docs'){
    const st=docsSubTab||getAllowedSubTabs('docs',user)[0];
    return st==='bases'||st==='preguntas'?'comercial':'expediente';
  }
  return 'general';
}

export function projectSectionTarget2027(section,user){
  const op=getAllowedSubTabs('operacion',user),docs=getAllowedSubTabs('docs',user);
  switch(section){
    case 'comercial': return {tab:'cotizacion',cotizacion:getAllowedSubTabs('cotizacion',user)[0]||null};
    case 'abastecimiento': return {tab:'docs',docs:'documentos'};
    case 'ejecucion': return {tab:'operacion',operacion:'vehiculos'};
    case 'entregas': return {tab:'operacion',operacion:'vehiculos'};
    case 'expediente': return {tab:'docs',docs:docs.includes('documentos')?'documentos':docs[0]||null};
    case 'economia': return {tab:'operacion',operacion:op.includes('facturacion')?'facturacion':op.includes('flujo')?'flujo':op[0]||null};
    default: return {tab:'resumen'};
  }
}

export function commercialTools2027(user){
  const tools=[];
  if(getAllowedSubTabs('cotizacion',user).length)tools.push('cotizacion');
  const docs=getAllowedSubTabs('docs',user);
  if(docs.includes('bases'))tools.push('bases');
  if(docs.includes('preguntas'))tools.push('preguntas');
  return tools;
}

export function projectSectionPreferenceKey2027(projectId){
  return 'lp2027:project-section:'+String(projectId||'unknown');
}
