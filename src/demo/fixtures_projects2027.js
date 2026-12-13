// LP-2027-PKG-01 — fixtures propiedad de DEV-004.
export function applyProjectFixtures2027(ctx){
  const {projects,vehicles,helpers}=ctx;
  const {clone,isoDay}=helpers||{};
  const byId=id=>projects.find(p=>p.id===id);

  // Proyecto en ejecución: cuatro estados de entrega + discrepancias deliberadas.
  const exec=byId('demo-broking-01');
  if(exec){
    exec.status='entrega';
    exec.responsable='Eduardo';
    exec.fechaContrato=exec.fechaContrato||isoDay(-5);
    const rows=[
      ['demo-exec-ent-1','En agencia/planta',null],
      ['demo-exec-ent-2','En armadora',null],
      ['demo-exec-ent-3','Entregada',null], // discrepancia: entregada sin acta
      ['demo-exec-ent-4','Cobrada',{fechaEntrega:isoDay(-1)}],
      ['demo-exec-ent-5','En armadora',{fechaEntrega:isoDay(-2)}], // discrepancia inversa
    ];
    rows.forEach(([,statusEntrega,acta],i)=>{
      const v=vehicles[i];
      if(!v)return;
      Object.assign(v,{
        projectId:exec.id,
        vin:i===0?'':('DEMO-EXEC-VIN-'+(i+1)),
        marca:'Marca Ejecución',modelo:'E'+(i+1),version:'DEMO',ano:2027,
        statusEntrega,actaEntrega:acta,statusDocs:'demo',ubicacion:'Patio demo',
        notas:'Fixture DEV-004 aislada.'
      });
    });
  }

  // Expediente crítico existente: mantener datos ficticios y obligar al selector a calcular salud.
  const docs=byId('demo-sathri-01');
  if(docs){ delete docs.documentHealth; }

  // OC en firma ya existe; mantenerla como escenario específico.
  const oc=byId('demo-oc-01');
  if(oc){ oc.responsable='Eduardo'; }

  // Proyecto asignado a Mauricio ya existe (Delta). No se duplican capturas.
  const mau=byId('demo-delta-01');
  if(mau){ mau.responsable='Mauricio'; }

  // Oferta presentada proviene de fixtures comerciales/003C sobre SATHRI.
  // Registro sin sociedad clasificable ya existe en demo-unclassified-01.
  return ctx;
}
