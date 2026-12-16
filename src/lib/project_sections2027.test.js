import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllowedProjectSections2027,legacyProjectSection2027,projectSectionTarget2027,commercialTools2027 } from './project_sections2027.js';
import { getAllowedSubTabs } from './permissions.js';

const admin={role:'admin'},employee={role:'empleado'};

test('empleado ve exactamente seis secciones y nunca Economía',()=>{
  assert.deepEqual(getAllowedProjectSections2027(employee).map(x=>x.id),['general','comercial','abastecimiento','ejecucion','entregas','expediente']);
  assert.deepEqual(commercialTools2027(employee),['cotizacion','bases','preguntas']);
  assert.deepEqual(getAllowedSubTabs('cotizacion',employee),['partidas','equipo','servicios']);
  assert.deepEqual(getAllowedSubTabs('operacion',employee),['vehiculos']);
  assert.deepEqual(getAllowedSubTabs('docs',employee),['documentos','bases','preguntas']);
});

test('admin ve las siete secciones',()=>{
  assert.deepEqual(getAllowedProjectSections2027(admin).map(x=>x.id),['general','comercial','abastecimiento','ejecucion','entregas','expediente','economia']);
});

test('identificadores legacy redirigen a sección sin perder permiso',()=>{
  assert.equal(legacyProjectSection2027('resumen',{},admin),'general');
  assert.equal(legacyProjectSection2027('cotizacion',{},admin),'comercial');
  assert.equal(legacyProjectSection2027('operacion',{operacionSubTab:'vehiculos'},admin),'ejecucion');
  assert.equal(legacyProjectSection2027('operacion',{operacionSubTab:'facturacion'},admin),'economia');
  assert.equal(legacyProjectSection2027('docs',{docsSubTab:'documentos'},admin),'expediente');
  assert.equal(legacyProjectSection2027('docs',{docsSubTab:'bases'},employee),'comercial');
  assert.equal(projectSectionTarget2027('economia',employee).operacion,'vehiculos');
});

test('QA-D5 permiso de lectura habilita sección Economía sin abrir escritura',()=>{
 const reader={role:'empleado',permissions:{economics_read:true,economics_write:false}};
 assert.ok(getAllowedProjectSections2027(reader).some(x=>x.id==='economia'));
 const mau={role:'admin',permissions:{economics_read:true,economics_write:false}};
 assert.ok(getAllowedProjectSections2027(mau).some(x=>x.id==='economia'));
 const denied={role:'admin',permissions:{economics_read:false,economics_write:false}};
 assert.equal(getAllowedProjectSections2027(denied).some(x=>x.id==='economia'),false);
});
