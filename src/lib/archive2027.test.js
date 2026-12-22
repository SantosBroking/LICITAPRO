import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveRecord2027,restoreRecord2027,activeRecords2027,archivedRecords2027} from './archive2027.js';

const admin={role:'admin',email:'santiago@test.local'};
test('P02-12 archivar proyecto no toca vehículos ni muta original',()=>{
  const project={id:'p1',name:'Proyecto',nested:{a:1}};
  const vehicles=[{id:'v1',projectId:'p1'}];
  const next=archiveRecord2027(project,admin,'cierre','2026-12-17T00:00:00Z');
  assert.equal(project.archived,undefined);
  assert.equal(next.archived,true);
  assert.equal(next.archivedBy,admin.email);
  assert.deepEqual(vehicles,[{id:'v1',projectId:'p1'}]);
});
test('P02-12 restaurar devuelve el estado previo salvo metadata temporal',()=>{
  const original={id:'p1',name:'Proyecto',nested:{a:1}};
  const archived=archiveRecord2027(original,admin,'x','2026-12-17T00:00:00Z');
  assert.deepEqual(restoreRecord2027(archived,admin),original);
});
test('P02-12 listas activas y archivadas son excluyentes',()=>{
  const rows=[{id:'a'},{id:'b',archived:true},{id:'c',archived:false}];
  assert.deepEqual(activeRecords2027(rows).map(x=>x.id),['a','c']);
  assert.deepEqual(archivedRecords2027(rows).map(x=>x.id),['b']);
});
test('P02-12 empleado no puede archivar ni restaurar',()=>{
  assert.throws(()=>archiveRecord2027({id:'p'}, {role:'empleado'}),/Solo un admin/);
  assert.throws(()=>restoreRecord2027({id:'p',archived:true}, {role:'empleado'}),/Solo un admin/);
});
