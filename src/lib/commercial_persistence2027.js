// LP-2027-DEV-003D — activación productiva deliberadamente compile-time.
export const LP2027_COMMERCIAL_PERSISTENCE=false;
export const LP2027_COMMERCIAL_UNAVAILABLE='no disponible — persistencia comercial productiva inactiva';

export function commercialPersistenceEnabled2027(runtime='production'){
  return runtime==='production'&&LP2027_COMMERCIAL_PERSISTENCE===true;
}
