// LP-2027-DEV-008 — fixtures ficticios.
export const ECONOMICS_SCENARIOS_2027=Object.freeze([10,11,12,13,14,15,16,17]);
export function economicsFixtureData2027(){
 return {
  projects:[
   {id:'econ-10',status:'contrato',cotizacion:{},ordenesCompra:[{ocStateV2:'confirmada',id:'oc-10',folio:'OC-E10',partidas:[{id:'l1',descripcion:'Unidad demo',cantidad:2,precioUnit:100,ivaBasis:'mas_iva'}]}]},
   {id:'econ-11',status:'contrato',cotizacion:{},ordenesCompra:[]},
   {id:'econ-12',status:'contrato',cotizacion:{},ordenesCompra:[{ocStateV2:'confirmada',id:'oc-12',folio:'OC-E12',partidas:[{id:'l1',cantidad:1,precioUnit:116,ivaBasis:'mas_iva'}]}]},
   {id:'econ-13',status:'cobrado',cotizacion:{},ordenesCompra:[]},
  ],
  snapshotCalc:{ventaTotal:1000,ventaSIVA:862.07,costoTotalCIVA:700,margen:30,margenNeto:20},
  vehicles:[
   {id:'ev1',projectId:'econ-10',facturaAgencia:{folio:'FA-1',total:500,fecha:'2026-12-10'},facturaGobierno:{folio:'FG-1',total:1000,fecha:'2026-12-12'}},
  ],
  flowProjection:{label:'fixture',retornos:[{base:100,valor:10}],fianzas:[{base:100,valor:5}]}
 };
}
