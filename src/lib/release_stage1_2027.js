// LP-2027-REL-01 — contrato explícito de superficies para Etapa 1.
export const STAGE1_LATER_MESSAGE='Disponible en una fase posterior';

const DEFERRED_PRODUCTION=new Set([
  'commercial_standalone_quotes',
  'commercial_versions',
  'commercial_df001',
  'supply_new',
  'inventory_new',
  'document_links_new',
  'document_requirements_new',
]);

export function stage1SurfaceState2027(surface,runtime='production'){
  if(runtime!=='production') return {available:true,deferred:false,message:null};
  const deferred=DEFERRED_PRODUCTION.has(surface);
  return {available:!deferred,deferred,message:deferred?STAGE1_LATER_MESSAGE:null};
}

export function stage1DeferredSurfaces2027(){
  return [...DEFERRED_PRODUCTION];
}
