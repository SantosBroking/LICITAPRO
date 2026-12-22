import test from 'node:test';
import assert from 'node:assert/strict';
import { PROJECT_GROUPS } from './project_groups.js';

test('project_groups conserva literalmente GRUPOS de Projects.js',()=>{
  assert.deepEqual(PROJECT_GROUPS,{
    proyecciones:['prospecto','analisis','preparacion','aclaraciones','presentada','evaluacion'],
    nuestros:['ganada','contrato','entrega','facturado','cobrado'],
    cerradas:['cerrado','perdida','cancelada'],
  });
});
