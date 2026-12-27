import {h,useState} from '../lib/core.js';
import {supplyRows2027,filterSupplyRows2027} from '../lib/supply2027.js';
import {canReceive,commitSupply,loadSupply,orderKey,operatingCompanies} from '../lib/receiving_preview.js';
import {formatBusinessDate} from '../lib/business_dates.js';
import {money} from '../lib/operations.js';

export default function SupplyCenter2027({projects=[],inboxItems,user,mode,scope}){
 const admin=user?.role==='admin',receiving=mode==='recepciones';
 const [supply,setSupply]=useState(()=>loadSupply());
 const [query,setQuery]=useState(''),[status,setStatus]=useState('');
 const [form,setForm]=useState(null),[message,setMessage]=useState('');
 const [selected,setSelected]=useState('');
 const [company,setCompany]=useState('');
 const society=scope==='Global'?company:scope;
 const visible=r=>!society||(r.sociedad||'Sin clasificar')===society;
 const orders=supplyRows2027(projects,supply.standalone,supply.receipts,inboxItems).filter(visible);
 const receipts=supply.receipts.filter(visible);
 const rows=filterSupplyRows2027(orders,query,{estado:status});
 const row=orders.find(r=>orderKey(r)===selected);
 const open=(action,initial={})=>{setMessage('');setForm({action,sociedad:society||'',...initial});};
 const field=(name,label,values)=>h('label',{key:name},label,
   h(values?'select':'input',{required:true,value:form[name]||'',maxLength:160,
    onChange:e=>setForm({...form,[name]:e.target.value})},values?[h('option',{key:'',value:''},'Seleccionar'),...values.map(([id,text])=>h('option',{key:id,value:id},text))]:null));
 const execute=e=>{
  e.preventDefault();
  try{
   setSupply(commitSupply(form.action,form,user));
   setMessage({draft:'Borrador guardado. Requiere autorización para recibir unidades.',receive:'Ingreso registrado. La unidad está en Existencias.',return:'Devolución registrada. Se conservó la recepción original.'}[form.action]);
   setForm(null);
  }catch(err){setMessage(err.message);}
 };
 const titles={draft:'Nueva orden sin proyecto',receive:'Recibir vehículo',return:'Devolver unidad'};
 if(form)return h('form',{className:'card supply-form',onSubmit:execute},
  h('h3',null,titles[form.action]),
  form.action==='return'?field('reason','Motivo de devolución'):h('div',{className:'grid-2'},
   form.order||society?h('strong',null,form.sociedad):field('sociedad','Sociedad operadora',operatingCompanies.map(x=>[x,x])),
   form.order?field('lineId','Partida de la orden',row.oc.partidas.filter(l=>l.id&&l.vehiculo).map(l=>[l.id,l.vehiculo])):field('concept','Modelo de vehículo'),
   ...(form.action==='draft'?[field('supplier','Proveedor'),field('quantity','Cantidad')]:
    [field('vin','VIN'),field('location','Ubicación de ingreso'),field('evidence','Referencia del comprobante')])),
  message&&h('p',{role:'alert'},message),
  h('div',{className:'supply-actions'},h('button',{type:'button',onClick:()=>{setForm(null);setMessage('');}},'Cancelar'),
   h('button',{className:'bp',type:'submit'},form.action==='draft'?'Guardar borrador':form.action==='return'?'Confirmar devolución':'Confirmar ingreso')));
 const notice=message&&h('p',{className:'op-notice',role:'status'},message);
 const chooser=scope==='Global'&&h('select',{'aria-label':'Filtrar compras por sociedad',value:company,onChange:e=>setCompany(e.target.value)},
  h('option',{value:''},'Todas las sociedades'),operatingCompanies.map(x=>h('option',{key:x},x)));
 const canCreate=admin&&society!=='Sin clasificar';
 if(receiving)return h('section',null,notice,
  h('div',{className:'supply-actions'},chooser,canCreate&&h('button',{className:'bp',onClick:()=>open('receive')},'Recibir vehículo sin OC')),
  h('div',{className:'card'},!receipts.length&&'Sin recepciones en esta sociedad.',
   receipts.slice().reverse().map(r=>{
    const corrected=receipts.some(x=>x.correctsReceiptId===r.id);
    return h('div',{className:'supply-item',key:r.id},
     h('div',null,h('strong',null,r.sociedad+' · '+r.location+' · '+formatBusinessDate(r.receivedAt)),
      h('p',null,r.lines.map(l=>[l.qty,l.concept,l.vin].filter(Boolean).join(' · ')).join(', ')),
      h('small',null,r.correctsReceiptId?'Devolución · '+r.reason:corrected?'Devuelta':r.evidenceRef||'Sin comprobante')),
     admin&&!corrected&&!r.correctsReceiptId&&r.actor&&h('button',{onClick:()=>open('return',{id:r.id})},'Devolver unidad'));
   })));
 if(row){
  const eligible=canReceive(row);
  return h('section',{className:'card'},notice,h('button',{onClick:()=>setSelected('')},'← Compras'),
   h('h3',{style:{marginBlock:14}},row.folio+' · '+row.supplier),
   h('p',null,[row.sociedad,row.projectName,row.state].join(' · ')),
   h('p',null,'Comprado '+row.purchased+' · recibido '+row.received+' · pendiente '+row.pending),
   row.oc.partidas?.map((line,i)=>h('div',{key:line.id||i,className:'supply-item'},line.vehiculo||line.descripcion||'Partida',h('span',null,line.cantidad+' unidades'),
    admin&&line.precioUnit!=null&&money.format(line.precioUnit))),
   receipts.filter(r=>row.projectId?r.originProjectId===row.projectId&&r.originOcId===row.oc.id:r.standalonePurchaseOrderId===row.oc.id).map(r=>h('p',{key:r.id},[formatBusinessDate(r.receivedAt),r.location,r.evidenceRef,r.reason].filter(Boolean).join(' · '))),
   admin&&eligible&&h('button',{className:'bp',onClick:()=>open('receive',{order:selected,sociedad:row.sociedad})},'Recibir vehículo'),
   admin&&!eligible&&h('p',null,'Para recibir se requiere una orden confirmada con una partida de vehículo pendiente.'));
 }
 return h('section',null,notice,h('div',{className:'supply-actions'},chooser,
  h('input',{type:'search','aria-label':'Buscar orden',placeholder:'Proveedor, folio o proyecto',value:query,onChange:e=>setQuery(e.target.value)}),
  h('select',{value:status,'aria-label':'Estado de compra',onChange:e=>setStatus(e.target.value)},h('option',{value:''},'Todos los estados'),
   [...new Set(orders.map(r=>r.state))].map(x=>h('option',{key:x,value:x},x.replaceAll('_',' ')))),
  canCreate&&h('button',{className:'bp',onClick:()=>open('draft')},'+ OC sin proyecto')),
  h('div',{className:'card'},!rows.length&&'Sin órdenes para estos filtros.',
   rows.map(r=>h('button',{key:orderKey(r),className:'supply-item',onClick:()=>setSelected(orderKey(r))},
    h('span',null,h('strong',null,r.folio+' · '+r.sociedad),h('small',null,r.projectName+' · '+r.supplier)),
    h('span',null,r.state.replaceAll('_',' '),h('small',null,'Recibido '+r.received+' de '+r.purchased+(r.incidents?' · Revisar incidencias':'')))))));
}
