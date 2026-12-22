import test from 'node:test';
import assert from 'node:assert/strict';
import {stage1SurfaceState2027,stage1DeferredSurfaces2027,STAGE1_LATER_MESSAGE} from './release_stage1_2027.js';
import {isNavigation2027Enabled} from './navigation2027.js';
import {LP2027_COMMERCIAL_PERSISTENCE} from './commercial_persistence2027.js';
import {LP2027_SUPPLY_PERSISTENCE} from './purchase_store2027.js';
import {LP2027_INVENTORY_PERSISTENCE} from './inventory_ledger2027.js';

test('REL-01 habilita navegación 2027 también en production',()=>{
  assert.equal(isNavigation2027Enabled(false,null),true);
  assert.equal(isNavigation2027Enabled(true,null),true);
});
test('REL-01 difiere superficies con persistencia OFF',()=>{
  for(const x of stage1DeferredSurfaces2027()) assert.deepEqual(stage1SurfaceState2027(x,'production'),{available:false,deferred:true,message:STAGE1_LATER_MESSAGE});
  for(const x of ['navigation','home','work','projects','commercial_project_quote','project_main','dossier_existing','economics','finance_editor','admin']) assert.deepEqual(stage1SurfaceState2027(x,'production'),{available:true,deferred:false,message:null});
  assert.equal(stage1DeferredSurfaces2027().length,7);
});
test('REL-01 no activa persistencias de Etapa 2',()=>{
  assert.equal(LP2027_COMMERCIAL_PERSISTENCE,false);
  assert.equal(LP2027_SUPPLY_PERSISTENCE,false);
  assert.equal(LP2027_INVENTORY_PERSISTENCE,false);
});
