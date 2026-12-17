import test from 'node:test';
import assert from 'node:assert/strict';
import { estadoOperativoOC } from './oc_estado.js';

function legacy(oc,{projectFirmas=[],inboxItems=[]}={}) {
  const find=x=>inboxItems.find(i=>(i.data&&i.data.ocId===x.id)||(i.data&&!i.data.ocId&&i.data.documentoFolio===x.folio));
  const approved=x=>{
    if(projectFirmas.some(f=>f.ocId===x.id&&(f.estatus==='en_firma'||f.estatus==='en_visto'||f.estatus==='completado'))) return true;
    const i=find(x); if(!i)return false;
    if(['aprobado','cerrado'].includes(i.status))return true;
    return !!(i.data&&['firmado','visto_final'].includes(i.data.firmaStatus));
  };
  const flow=x=>{
    const f=projectFirmas.find(f=>f.ocId===x.id&&f.estatus!=='completado'); if(f)return f;
    const i=find(x); if(!i)return undefined;
    if(['pendiente','en_revision','cambios_solicitados'].includes(i.status))return i;
    if(i.data&&i.data.firmaStatus==='pendiente_firma')return i;
  };
  if(oc.estadoOperativo==='cancelada')return 'cancelada';
  if(approved(oc))return 'firmada';
  if(flow(oc))return 'en_firma';
  if(oc.estadoOperativo)return oc.estadoOperativo;
  return 'emitida';
}
test('estadoOperativoOC conserva equivalencia legacy',()=>{
  const cases=[
    [{id:'1',folio:'A',estadoOperativo:'cancelada'},{}],
    [{id:'2',folio:'B'},{}],
    [{id:'3',folio:'C',estadoOperativo:'enviada_proveedor'},{}],
    [{id:'4',folio:'D'},{projectFirmas:[{ocId:'4',estatus:'en_firma'}]}],
    [{id:'5',folio:'E'},{inboxItems:[{status:'pendiente',data:{ocId:'5',firmaStatus:'pendiente_firma'}}]}],
    [{id:'6',folio:'F'},{inboxItems:[{status:'aprobado',data:{ocId:'6',firmaStatus:'pendiente_firma'}}]}],
  ];
  for(const [oc,ctx] of cases) assert.equal(estadoOperativoOC(oc,ctx),legacy(oc,ctx));
});
