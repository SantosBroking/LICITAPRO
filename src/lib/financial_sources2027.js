// LP-2027-DEV-008 — inventario de fuentes financieras, solo lectura.
// No define criterios contables nuevos.
export const FINANCIAL_SOURCE_DIAGNOSTIC_2027=Object.freeze([
 {concept:'Cotizaciones congeladas',source:'quote_versions2027.snapshot.calc',availability:'preview',reliability:'alta',granularity:'proyecto/versión',permissions:'admin',defects:'Solo preview'},
 {concept:'Importe contratado',source:'No existe; oferta presentada/autorizada como referencia',availability:'no existe',reliability:'n/a',granularity:'proyecto',permissions:'n/a',defects:'P02-13 / P03-06'},
 {concept:'Costos presupuestados',source:'calcCotizacion / snapshot.calc',availability:'existe',reliability:'alta',granularity:'proyecto/concepto',permissions:'admin',defects:null},
 {concept:'Órdenes de compra / comprometido',source:'project.ordenesCompra[].partidas cantidad*precioUnit',availability:'existe',reliability:'media',granularity:'OC/línea',permissions:'admin',defects:'Base IVA de precioUnit no verificada'},
 {concept:'Recepciones / inventario',source:'PKG-02 Preview',availability:'preview',reliability:'media',granularity:'recepción/vehículo',permissions:'admin escritura',defects:'Persistencia productiva OFF'},
 {concept:'Facturas proveedor',source:'vehicle.facturaAgencia/facturaEquipo',availability:'existe',reliability:'media',granularity:'vehículo',permissions:'costo proveedor según permisos actuales',defects:'captura/parseo documental'},
 {concept:'Facturas cliente',source:'vehicle.facturaGobierno',availability:'existe',reliability:'media',granularity:'vehículo',permissions:'admin',defects:null},
 {concept:'Pagos',source:'No existe registro real',availability:'no existe',reliability:'n/a',granularity:'n/a',permissions:'n/a',defects:'Flujo solo proyecta'},
 {concept:'Cobros',source:"statusEntrega='Cobrada' / project.status='cobrado'",availability:'parcial',reliability:'baja',granularity:'vehículo/proyecto',permissions:'operativo',defects:'Sin monto/fecha de cobro'},
 {concept:'Anticipos',source:'Flujo.js',availability:'proyección',reliability:'baja',granularity:'proyecto',permissions:'admin',defects:'No tesorería real'},
 {concept:'Fianzas / retornos',source:'cotizacion.fianzas / cotizacion.retornos',availability:'existe',reliability:'media',granularity:'proyecto/partida',permissions:'admin',defects:'F08: Flujo lee monto pero datos usan base/valor; aplica *1.16'},
 {concept:'Financiamiento',source:'No existe',availability:'no existe',reliability:'n/a',granularity:'n/a',permissions:'n/a',defects:null},
 {concept:'Impuestos',source:'IVA definido en múltiples lugares',availability:'parcial',reliability:'media',granularity:'varia',permissions:'varia',defects:'Criterio no uniforme'},
 {concept:'Gastos',source:'No existe registro estructurado',availability:'no existe',reliability:'n/a',granularity:'n/a',permissions:'n/a',defects:null},
 {concept:'Flujo de efectivo',source:'Flujo.js',availability:'proyección',reliability:'baja',granularity:'proyecto/fecha',permissions:'admin',defects:'Proyección, no tesorería; F08'},
 {concept:'montoEstimado',source:'project.montoEstimado',availability:'existe',reliability:'baja',granularity:'proyecto',permissions:'roles actuales',defects:'manual'},
 {concept:'project_financials',source:'public.project_financials',availability:'existe',reliability:'baja',granularity:'proyecto',permissions:'RLS admin',defects:'30 filas al diagnóstico; ningún lector en código'},
 {concept:'dashboard_metrics',source:'DEV-002',availability:'existe',reliability:'media',granularity:'agregado',permissions:'según lente',defects:'No sustituye economía del proyecto'},
]);
