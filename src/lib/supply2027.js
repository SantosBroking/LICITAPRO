import {projectSociety} from './navigation2027.js';
// LP-2027-DEV-005 — selectores puros de abastecimiento.
import {estadoOperativoOC} from './oc_estado.js';
export const PURCHASE_REQUEST_MODEL_STATUS='no existe en el modelo actual — → DECISIÓN';
export function supplyRows2027(projects=[],standalone=[],receipts=[],inboxItems=[]){
 const projectRows=projects.flatMap(project=>(project.ordenesCompra||[]).map(oc=>({
   source:'legacy_project',projectId:project.id,projectName:project.name,client:project.dependencia||'',
   sociedad:projectSociety(project)||'Sin clasificar',supplier:oc.proveedor||'',folio:oc.folio||oc.id,date:oc.fecha||'',
   state:estadoOperativoOC(oc,{projectFirmas:project.firmas||[],inboxItems:inboxItems.filter(i=>i.project_id===project.id)}),oc,
 })));
 const standaloneRows=standalone.map(oc=>({source:'standalone',projectId:null,projectName:'Sin proyecto',client:'',sociedad:oc.sociedad||'',supplier:oc.proveedor_nombre||oc.proveedor||'',folio:oc.folio||oc.id,date:oc.fecha||'',state:oc.estadoOperativo||oc.status||'borrador',oc}));
 return [...projectRows,...standaloneRows].map(row=>{
   const rs=receipts.filter(r=>(row.source==='legacy_project'&&r.originProjectId===row.projectId&&r.originOcId===(row.oc.id||row.oc.folio))||(row.source==='standalone'&&r.standalonePurchaseOrderId===row.oc.id));
   const purchased=(row.oc.partidas||[]).reduce((s,l)=>s+(Number(l.cantidad)||0),0);
   const receivedNet=rs.flatMap(r=>r.lines||[]).reduce((s,l)=>s+(Number(l.qty)||0),0);
   const received=Math.max(0,receivedNet);
   const correctionOverrun=receivedNet<0?1:0;
   return {...row,purchased,received,receivedNet,pending:Math.max(0,purchased-received),incidents:rs.flatMap(r=>r.lines||[]).filter(l=>l.incident).length+correctionOverrun};
 });
}
export function filterSupplyRows2027(rows=[],q='',filters={}){
 const term=String(q||'').toLowerCase();
 return rows.filter(r=>(!filters.sociedad||r.sociedad===filters.sociedad)&&(!filters.estado||r.state===filters.estado)&&(!term||[r.supplier,r.folio,r.projectName,r.client,JSON.stringify(r.oc)].join(' ').toLowerCase().includes(term)));
}
