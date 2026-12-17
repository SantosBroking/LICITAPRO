// LP-2027 — preparación de migración financiera (dry-run puro).
// Nunca escribe Supabase, nunca borra y nunca convierte snapshots de calcCotizacion en tesorería.

const LEGACY_KEYS = new Set([
 'ventaSIVA','ventaTotal','ivaVenta','costoVehSIVA','costoVehCIVA','costoEqSIVA','costoEqCIVA',
 'costoServSIVA','costoServCIVA','costoRetornosSIVA','costoFianzasSIVA','costoInternosSIVA',
 'costoTotalSIVA','costoTotalCIVA','ivaVeh','ivaEq','ivaServ','ivaRetornos','ivaFianzas',
 'ivaAcreditable','ivaAlSAT','ivaAUtilidad','ivaSobrante','utilBruta','utilNeta','margen',
 'margenNeto','totalRetornos','totalFianzas','unidades','ivaSelectivo'
]);

export function classifyLegacyFinancialSnapshot2027(row={}){
 const data=row?.data&&typeof row.data==='object'&&!Array.isArray(row.data)?row.data:{};
 const keys=Object.keys(data);
 const recognized=keys.filter(k=>LEGACY_KEYS.has(k));
 const unknown=keys.filter(k=>!LEGACY_KEYS.has(k));
 return {
  projectId:row.project_id||row.projectId||null,
  snapshotType:'legacy_calcCotizacion',
  source:'public.project_financials',
  sourceUpdatedAt:row.updated_at||row.updatedAt||null,
  recognizedKeys:recognized,
  unknownKeys:unknown,
  calcSnapshot:{...data},
  createsTreasuryEvents:false,
  createsCashEvents:false,
  createsFundingEvents:false,
  deletesSource:false,
 };
}

export function dryRunFinanceMigration2027({projects=[],legacyRows=[]}={}){
 const projectIds=new Set((projects||[]).map(p=>p?.id).filter(Boolean));
 const seen=new Set(),duplicates=[];
 const snapshots=(legacyRows||[]).map(classifyLegacyFinancialSnapshot2027);
 const orphanProjectIds=[];
 for(const s of snapshots){
  if(s.projectId&&seen.has(s.projectId))duplicates.push(s.projectId);
  if(s.projectId)seen.add(s.projectId);
  if(!s.projectId||!projectIds.has(s.projectId))orphanProjectIds.push(s.projectId);
 }
 const unknownKeys=[...new Set(snapshots.flatMap(s=>s.unknownKeys))].sort();
 return {
  mode:'DRY_RUN_ONLY',
  sourceRows:snapshots.length,
  mappedSnapshots:snapshots.length,
  treasuryEventsCreated:0,
  cashEventsCreated:0,
  fundingEventsCreated:0,
  sourceRowsDeleted:0,
  duplicateProjectIds:[...new Set(duplicates)],
  orphanProjectIds:[...new Set(orphanProjectIds)],
  unknownLegacyKeys:unknownKeys,
  reversible:true,
  safeToWrite:false,
  snapshots,
 };
}

export function financePersistenceRecommendation2027(){
 return {
  legacy:'Conservar project_financials como snapshot histórico hasta migración autorizada',
  structured:'Persistir finance2027 fuera de projects.data en almacenamiento financiero sensible',
  read:'Exponer solo mediante permiso economics_read/economics_write verificado server-side',
  write:'Reutilizar función API existente o consolidar dispatch; no aumentar top-level API count',
  production:'Requiere autorización productiva separada',
 };
}
