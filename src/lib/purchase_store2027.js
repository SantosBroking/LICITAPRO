// LP-2027-DEV-005 — OC sin proyecto. Persistencia productiva OFF.
export const LP2027_SUPPLY_PERSISTENCE=false;
const clone=v=>structuredClone(v);
const admin=u=>u?.role==='admin';
const scrub=o=>{
  const x=clone(o); delete x.subtotal;delete x.iva;delete x.total;
  x.partidas=(x.partidas||[]).map(p=>{const q={...p};delete q.precioUnit;delete q.costo;delete q.total;return q;});
  return x;
};
export function createDemoPurchaseStore2027(seed=[]){
  let rows=seed.map(clone);
  return {
    list(user,filters={}){ let out=rows.filter(r=>(!filters.sociedad||r.sociedad===filters.sociedad)); return out.map(r=>admin(user)?clone(r):scrub(r)); },
    get(id,user){ const r=rows.find(x=>x.id===id); return r?(admin(user)?clone(r):scrub(r)):null; },
    create(input,user){
      if(!admin(user))throw new Error('no autorizado');
      if(!['BROKING','SATHRI'].includes(input?.sociedad))throw new Error('sociedad inválida');
      const row={...clone(input),id:input.id||('PO-DEMO-'+(rows.length+1)),project_id:null,created_at:new Date().toISOString()};
      rows=[...rows,row]; return clone(row);
    },
    linkReference(id,projectId,user){
      if(!admin(user))throw new Error('no autorizado');
      const i=rows.findIndex(x=>x.id===id);if(i<0)throw new Error('OC no encontrada');
      rows[i]={...rows[i],project_reference:projectId||null}; return clone(rows[i]);
    }
  };
}
export function createProductivePurchaseStore2027(){
  if(!LP2027_SUPPLY_PERSISTENCE)throw new Error('LP2027_SUPPLY_PERSISTENCE=false');
  throw new Error('adaptador productivo no activado');
}
