import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAV_2027_MAIN,NAV_2027_ADMIN,NAV_2027_MOBILE,isNavigation2027Enabled,
  projectSociety,filterProjectsBySociety,filterVehiclesBySociety,SOCIETY_OPTIONS
} from './navigation2027.js';
import { canView, sanitizeView } from './permissions.js';

const admin={role:'admin'}, employee={role:'empleado'};

test('mapa 2027 contiene 7 módulos principales y administración separada',()=>{
  assert.deepEqual(NAV_2027_MAIN.map(x=>x.label),['Inicio','Mi trabajo','Comercial','Proyectos','Inventario','Catálogo','Directorio']);
  assert.deepEqual(NAV_2027_ADMIN.map(x=>x.label),['Reportes','Configuración','Bitácora']);
  assert.deepEqual(NAV_2027_MOBILE.map(x=>x.label),['Inicio','Trabajo','Comercial','Proyectos','Más']);
});

test('interruptor: demo 2027 por defecto, production conserva navegación actual salvo flag',()=>{
  const off={getItem:()=>null}, on={getItem:k=>k==='lp_nav'?'2027':null};
  assert.equal(isNavigation2027Enabled(true,off),true);
  assert.equal(isNavigation2027Enabled(false,off),false);
  assert.equal(isNavigation2027Enabled(false,on),true);
});

test('permisos y deep links conservan seguridad',()=>{
  for(const id of ['dashboard','work','commercial','projects','inventory','catalog','companies','project_detail']){
    assert.equal(canView(id,employee),true,id);
  }
  for(const id of ['reports','settings','audit']) assert.equal(canView(id,employee),false,id);
  assert.equal(canView('reports',admin),true);
  assert.equal(sanitizeView('project_detail',employee),'project_detail');
  assert.equal(sanitizeView('reports',employee),'dashboard');
  // El espacio compacto no es una ruta global: un deep-link inventado nunca lo abre.
  assert.equal(canView('quote_workspace_2027',employee),false);
  assert.equal(sanitizeView('quote_workspace_2027',employee),'dashboard');
});

test('selector de sociedad usa solo campos existentes y ambiguos quedan solo Global',()=>{
  const ps=[
    {id:'a',company:'BROKING',empresaLicitante:'BROKING'},
    {id:'b',company:'SATHRI',empresaLicitante:''},
    {id:'c',company:'BROKING',empresaLicitante:'SATHRI'},
    {id:'d',company:'OTRA',empresaLicitante:''},
    {id:'e'},
  ];
  assert.equal(projectSociety(ps[0]),'BROKING');
  assert.equal(projectSociety(ps[1]),'SATHRI');
  assert.equal(projectSociety(ps[2]),null);
  assert.equal(projectSociety(ps[3]),null);
  assert.deepEqual(filterProjectsBySociety(ps,'BROKING').map(p=>p.id),['a']);
  assert.equal(filterProjectsBySociety(ps,'Global').length,5);
  assert.deepEqual(filterProjectsBySociety(ps,'Sin clasificar').map(p=>p.id),['c','d','e']);
  assert.deepEqual(SOCIETY_OPTIONS,['Global','BROKING','SATHRI','Sin clasificar']);
  const vs=[{id:'v1',projectId:'a'},{id:'v2',projectId:'b'},{id:'v3',projectId:'d'}];
  assert.deepEqual(filterVehiclesBySociety(vs,ps,'SATHRI').map(v=>v.id),['v2']);
});
