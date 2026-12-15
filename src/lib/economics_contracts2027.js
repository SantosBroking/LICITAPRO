// LP-2027-PKG-03 — contrato compartido DEV-008.
// No crea fórmulas. Solo normaliza líneas ya calculadas/registradas.
export const ECONOMICS_UNAVAILABLE='No disponible';
const line=(x={})=>({
  value:x.value===undefined?null:x.value,
  source:x.source??'No disponible',
  reliability:x.reliability??'no disponible',
  granularity:x.granularity??'proyecto',
  asOf:x.asOf??null,
  note:x.note??null,
  breakdown:x.breakdown??null,
});

export function getProjectEconomics(project={},deps={},user={}){
  if(user?.role!=='admin') return null;
  if(typeof deps.getProjectEconomics==='function') return deps.getProjectEconomics(project,user);
  const source=deps.layers||{};
  const layer=k=>Object.fromEntries(Object.entries(source[k]||{}).map(([name,value])=>[name,line(value)]));
  return {A:layer('A'),B:layer('B'),C:layer('C'),D:layer('D'),E:layer('E')};
}

export function economicsLine2027(value,source,meta={}){
  return line({value,source,...meta});
}
