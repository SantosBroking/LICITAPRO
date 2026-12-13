import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectOverviewBasic2027 } from './project_overview2027.js';

test('Main Page básica conserva fuente para cada dato',()=>{
 const r=buildProjectOverviewBasic2027({company:'BROKING',dependencia:'Cliente',municipio:'M',nivelGobierno:'Estatal',description:'Objeto',numLicitacion:'L-1',tipoProcedimiento:'LP',responsable:'Eduardo',status:'preparacion',fechaContrato:'2027-01-01',statusHistory:[{fecha:'2026-12-01'}]});
 assert.deepEqual(r.society,{value:'BROKING',source:'projectSociety(project)'});
 assert.match(r.client.value,/Cliente/); assert.match(r.client.source,/dependencia/);
 assert.match(r.object.value,/Objeto/);
 assert.equal(r.responsible.value,'Eduardo');
 assert.notEqual(r.contractual.status.value,'Dato no disponible');
 assert.equal(r.contractual.contractDate.value,'2027-01-01');
});

test('Main Page usa Dato no disponible y Sin clasificar sin inferir',()=>{
 const r=buildProjectOverviewBasic2027({});
 assert.equal(r.society.value,'Sin clasificar');
 assert.equal(r.client.value,'Dato no disponible');
 assert.equal(r.object.value,'Dato no disponible');
 assert.equal(r.responsible.value,'Dato no disponible');
 assert.equal(r.contractual.status.value,'Dato no disponible');
});
