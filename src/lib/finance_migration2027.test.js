import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyLegacyFinancialSnapshot2027,dryRunFinanceMigration2027,financePersistenceRecommendation2027} from './finance_migration2027.js';

test('legacy project_financials se clasifica como snapshot y nunca como tesorería',()=>{
 const x=classifyLegacyFinancialSnapshot2027({project_id:'p1',updated_at:'2026-12-07',data:{ventaTotal:1160,costoTotalSIVA:500,margen:.2}});
 assert.equal(x.snapshotType,'legacy_calcCotizacion');
 assert.equal(x.createsTreasuryEvents,false);
 assert.equal(x.createsCashEvents,false);
 assert.equal(x.deletesSource,false);
 assert.deepEqual(x.unknownKeys,[]);
});

test('dry-run reconcilia proyectos y no propone escrituras',()=>{
 const x=dryRunFinanceMigration2027({
  projects:[{id:'p1'},{id:'p2'}],
  legacyRows:[
   {project_id:'p1',data:{ventaTotal:100}},
   {project_id:'p2',data:{utilNeta:20}}
  ]
 });
 assert.equal(x.mode,'DRY_RUN_ONLY');
 assert.equal(x.sourceRows,2);
 assert.equal(x.mappedSnapshots,2);
 assert.equal(x.treasuryEventsCreated,0);
 assert.equal(x.sourceRowsDeleted,0);
 assert.deepEqual(x.orphanProjectIds,[]);
 assert.equal(x.safeToWrite,false);
 // LP-2027-QA-02: invariantes explícitas del dry-run.
 assert.equal(x.cashEventsCreated,0);
 assert.equal(x.fundingEventsCreated,0);
 for(const s of x.snapshots){
  assert.equal(s.createsTreasuryEvents,false);
  assert.equal(s.createsCashEvents,false);
  assert.equal(s.createsFundingEvents,false);
  assert.equal(s.deletesSource,false);
 }
});

test('dry-run detecta huérfanos duplicados y llaves no reconocidas',()=>{
 const x=dryRunFinanceMigration2027({
  projects:[{id:'p1'}],
  legacyRows:[
   {project_id:'p1',data:{ventaTotal:100,extraLegacy:1}},
   {project_id:'p1',data:{utilNeta:20}},
   {project_id:'p9',data:{margen:.1}}
  ]
 });
 assert.deepEqual(x.duplicateProjectIds,['p1']);
 assert.deepEqual(x.orphanProjectIds,['p9']);
 assert.deepEqual(x.unknownLegacyKeys,['extraLegacy']);
});

test('recomendación mantiene finanzas fuera de projects.data y sin API adicional',()=>{
 const r=financePersistenceRecommendation2027();
 assert.match(r.structured,/fuera de projects\.data/);
 assert.match(r.write,/no aumentar top-level API count/);
 assert.match(r.production,/autorización productiva separada/);
});
