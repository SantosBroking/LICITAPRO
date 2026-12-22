import {h,useState} from '../lib/core.js';
import {supplyRows2027,filterSupplyRows2027,PURCHASE_REQUEST_MODEL_STATUS} from '../lib/supply2027.js';
import {supplyFixtureData2027} from '../demo/fixtures_supply2027.js';
import {materializeReceiptVehiclePreview2027} from '../lib/inventory_preview_store2027.js';

const btn={minHeight:44,padding:'8px 12px'};
const clone=v=>structuredClone(v);
const admin=u=>u?.role==='admin';
const noCosts=(row,user)=>{
 if(admin(user))return row;
 const x=clone(row);
 if(x.oc){delete x.oc.subtotal;delete x.oc.iva;delete x.oc.total;x.oc.partidas=(x.oc.partidas||[]).map(p=>{const q={...p};delete q.precioUnit;delete q.costo;delete q.total;return q;});}
 return x;
};

export default function SupplyCenter2027({projects=[],user,mode='compras',standalone:standaloneProp,setStandalone:setStandaloneProp,receipts:receiptsProp,setReceipts:setReceiptsProp}){
 const fixture=supplyFixtureData2027();
 const [standaloneLocal,setStandaloneLocal]=useState(()=>fixture.standalonePurchaseOrders.map(clone));
 const [receiptsLocal,setReceiptsLocal]=useState(()=>fixture.receipts.map(clone));
 const standalone=standaloneProp||standaloneLocal;
 const receipts=receiptsProp||receiptsLocal;
 const setStandalone=setStandaloneProp||setStandaloneLocal;
 const setReceipts=setReceiptsProp||setReceiptsLocal;
 const [query,setQuery]=useState('');
 const [sociedad,setSociedad]=useState('');
 const [estado,setEstado]=useState('');
 const [selected,setSelected]=useState(null);
 const [message,setMessage]=useState('');
 const rows=filterSupplyRows2027(supplyRows2027(projects,standalone,receipts).map(r=>noCosts(r,user)),query,{sociedad,estado});
 const createStandalone=()=>{
   if(!admin(user))return;
   const id='po-ui-'+Date.now();
   setStandalone(r=>[...r,{id,sociedad:'BROKING',project_id:null,folio:'OC-DEMO-'+String(r.length+2).padStart(3,'0'),fecha:new Date().toISOString().slice(0,10),status:'borrador',proveedor_nombre:'Proveedor Demo',partidas:[{id:id+'-line-1',cantidad:1,vehiculo:'Unidad demo para recepción',precioUnit:0}]}]);
   setMessage('OC sin proyecto creada solo en Preview. No se creó ningún proyecto.');
 };
 const registerReceipt=oc=>{
   if(!admin(user))return;
   const id='rec-ui-'+Date.now();
   const vin='DEMO-REC-'+String(Date.now()).slice(-8);
   const receipt={id,sociedad:oc.sociedad||'BROKING',originKind:oc.source==='legacy_project'?'project_oc':'standalone_oc',originProjectId:oc.projectId||null,originOcId:oc.oc?.id||null,standalonePurchaseOrderId:oc.source==='standalone'?oc.oc?.id:null,idempotencyKey:'ui-'+id,receivedAt:new Date().toISOString(),location:'Patio Demo',evidenceRef:'demo://storage/'+id+'.jpg',lines:[{lineRef:oc.oc?.partidas?.[0]?.id||'sin-correspondencia',concept:oc.oc?.partidas?.[0]?.vehiculo||'Recepción Preview',qty:1,vin,pendingBefore:Math.max(0,oc.pending||0),correspondenceStatus:oc.oc?.partidas?.[0]?.id?'exact':'unreliable'}]};
   setReceipts(r=>[...r,receipt]);
   materializeReceiptVehiclePreview2027({receiptId:id,sociedad:receipt.sociedad,location:receipt.location,line:receipt.lines[0],originOcId:oc.oc?.id||null});
   setMessage('Recepción ficticia registrada. Esta operación generó el ingreso físico y una nueva existencia; la OC por sí sola no.');
 };
 const correctReceipt=rec=>{
   if(!admin(user)||rec.movementKind==='correction'||rec.correctsReceiptId)return;
   setReceipts(r=>[...r,{id:'corr-'+Date.now(),sociedad:rec.sociedad,originKind:rec.originKind,originProjectId:rec.originProjectId,originOcId:rec.originOcId,standalonePurchaseOrderId:rec.standalonePurchaseOrderId,idempotencyKey:'corr-'+rec.id+'-'+Date.now(),receivedAt:new Date().toISOString(),location:rec.location,movementKind:'correction',correctsReceiptId:rec.id,lines:(rec.lines||[]).map(l=>({...l,qty:-Math.abs(Number(l.qty)||0)}))}]);
   setMessage('Contramovimiento creado; el original permanece visible.');
 };
 if(mode==='recepciones'){
   return h('div',null,
    message&&h('div',{className:'card',style:{padding:10,marginBottom:10,fontSize:12}},message),
    admin(user)&&h('button',{style:{...btn,marginBottom:10},onClick:()=>setMessage('Para recepción sin OC, el Preview usa el mismo formulario demo con origen “sin OC”.')},'Registrar recepción sin OC'),
    h('div',{className:'card'},receipts.map(r=>{
      const corrected=receipts.some(x=>x.correctsReceiptId===r.id);
      return h('div',{key:r.id,style:{padding:10,borderBottom:'1px solid var(--b2)',fontSize:12,textDecoration:corrected?'line-through':'none',opacity:corrected?0.65:1}},
       h('strong',null,r.id),' · ',r.sociedad,' · ',r.location||'—',' · ',(r.lines||[]).reduce((s,l)=>s+(Number(l.qty)||0),0),' unidad(es)',
       corrected&&h('span',{style:{marginLeft:8,fontSize:10,fontWeight:700}},'corregido'),
       h('div',{style:{fontSize:10,color:'var(--t3)',marginTop:4}},'Evidencia: '+(r.evidenceRef||'Dato no disponible')+' · origen: '+r.originKind),
       admin(user)&&!corrected&&r.movementKind!=='correction'&&!r.correctsReceiptId&&h('button',{style:{...btn,marginTop:6},onClick:()=>correctReceipt(r)},'Corregir / devolver')
      );
    }))
   );
 }
 if(selected){
   const row=rows.find(r=>(r.folio||r.oc?.id)===selected);
   if(row)return h('div',null,
    h('button',{style:btn,onClick:()=>setSelected(null)},'← Compras'),
    h('div',{className:'card',style:{marginTop:10}},
      h('h3',null,row.folio+' · '+row.supplier),
      h('div',{style:{fontSize:12}},row.sociedad+' · '+row.projectName+' · '+row.date+' · '+row.state),
      h('div',{style:{fontSize:12,marginTop:8}},'Comprado '+row.purchased+' · recibido '+row.received+' · pendiente '+row.pending+' · incidencias '+row.incidents),
      h('div',{style:{marginTop:10,fontSize:11,fontWeight:700}},'Líneas'),
      (row.oc?.partidas||[]).map((p,i)=>h('div',{key:p.id||i,style:{padding:'6px 0',fontSize:11,borderTop:'1px solid var(--b2)'}},(p.vehiculo||p.marca||p.modelo||'Partida')+' · '+(p.cantidad||0),!admin(user)?'':' · '+(p.precioUnit!=null?'$'+p.precioUnit:'sin costo'))),
      h('div',{style:{marginTop:10,fontSize:11,fontWeight:700}},'Recepciones vinculadas'),
      receipts.filter(r=>(row.source==='legacy_project'&&r.originProjectId===row.projectId&&r.originOcId===(row.oc.id||row.oc.folio))||(row.source==='standalone'&&r.standalonePurchaseOrderId===row.oc.id)).map(r=>h('div',{key:r.id,style:{fontSize:11,padding:'5px 0'}},r.id+' · '+r.location)),
      admin(user)&&h('button',{style:{...btn,marginTop:10},onClick:()=>registerReceipt(row)},'Registrar recepción')
    )
   );
 }
 const quick=[
  ['Necesidades sin cubrir',rows.filter(r=>r.pending>0)],
  ['Pendientes de autorización',rows.filter(r=>['borrador','emitida','en_firma'].includes(r.state))],
  ['Pendientes de recepción',rows.filter(r=>r.pending>0&&r.received===0)],
  ['Recepciones parciales',rows.filter(r=>r.received>0&&r.pending>0)],
  ['Completadas',rows.filter(r=>r.purchased>0&&r.pending===0)],
  ['Incidencias',rows.filter(r=>r.incidents>0)],
 ];
 return h('div',null,
  message&&h('div',{className:'card',style:{padding:10,marginBottom:10,fontSize:12}},message),
  h('div',{className:'card',style:{padding:10,marginBottom:10,fontSize:11}},'Solicitud de compra: '+PURCHASE_REQUEST_MODEL_STATUS),
  h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',marginBottom:10}},quick.map(([label,list])=>h('span',{key:label,style:{fontSize:10,padding:'6px 8px',border:'1px solid var(--b2)',borderRadius:'var(--r)'}},label+' · '+list.length))),
  h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}},
    h('input',{value:query,onChange:e=>setQuery(e.target.value),placeholder:'Proveedor, folio, proyecto, cliente o VIN',style:{minHeight:44,flex:'1 1 250px'}}),
    h('select',{value:sociedad,onChange:e=>setSociedad(e.target.value),style:{minHeight:44,width:'auto'}},h('option',{value:''},'Todas las sociedades'),h('option',{value:'BROKING'},'BROKING'),h('option',{value:'SATHRI'},'SATHRI')),
    h('select',{value:estado,onChange:e=>setEstado(e.target.value),style:{minHeight:44,width:'auto'}},h('option',{value:''},'Todos los estados'),['borrador','emitida','en_firma','firmada','archivada_expediente'].map(x=>h('option',{key:x,value:x},x))),
    admin(user)&&h('button',{style:btn,onClick:createStandalone},'+ OC sin proyecto')
  ),
  h('div',{className:'card'},rows.map(r=>h('button',{key:(r.source+':'+(r.folio||r.oc?.id)),onClick:()=>setSelected(r.folio||r.oc?.id),style:{display:'grid',gridTemplateColumns:'minmax(105px,.8fr) minmax(130px,1.1fr) minmax(130px,1.2fr) minmax(95px,.8fr) repeat(4,minmax(70px,.55fr))',gap:7,width:'100%',textAlign:'left',padding:10,minHeight:44,borderBottom:'1px solid var(--b2)',fontSize:10,overflow:'hidden'}},
    h('span',null,r.sociedad||'—'),h('span',null,r.supplier||'—'),h('span',null,r.projectName),h('span',null,r.folio),h('span',null,r.state),h('span',null,'C '+r.purchased),h('span',null,'R '+r.received),h('span',null,'P '+r.pending+(r.incidents?' · ⚠ '+r.incidents:''))
  )))
 );
}
