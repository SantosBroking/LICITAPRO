import test from 'node:test';
import assert from 'node:assert/strict';
import {getProjectSupplyState,getStock,SUPPLY_DATA_UNAVAILABLE,SUPPLY_UNRELIABLE_MATCH} from './supply_contracts2027.js';

test('mantiene categorías separadas y no suma entre ellas',()=>{
  const r=getProjectSupplyState({id:'p'},{needs:[
    {category:'vehiculos',identity:'CAT-1',offered:2,contracted:{value:2,source:'contrato'}},
    {category:'equipamiento',identity:'CAT-1',offered:7,contracted:{value:7,source:'contrato'}},
  ],purchases:[
    {category:'vehiculos',identity:'CAT-1',qty:1},
    {category:'equipamiento',identity:'CAT-1',qty:3},
  ]});
  assert.equal(r.vehiculos[0].purchased.value,1);
  assert.equal(r.equipamiento[0].purchased.value,3);
});

test('servicios nunca producen existencias ni asignaciones físicas',()=>{
  const r=getProjectSupplyState({},{needs:[{category:'servicios',identity:'S-1',offered:1}]});
  assert.equal(r.servicios[0].received.value,SUPPLY_DATA_UNAVAILABLE);
  assert.equal(r.servicios[0].assigned.value,SUPPLY_DATA_UNAVAILABLE);
});

test('sin identificador exacto no cruza por marca/modelo/texto',()=>{
  const r=getProjectSupplyState({},{needs:[{category:'vehiculos',offered:1,marca:'X',modelo:'Y'}],
    purchases:[{category:'vehiculos',identity:'CAT-X',qty:1,marca:'X',modelo:'Y'}]});
  assert.equal(r.vehiculos[0].identity,SUPPLY_UNRELIABLE_MATCH);
  assert.equal(r.vehiculos[0].purchased.value,SUPPLY_DATA_UNAVAILABLE);
});

test('sin cantidad contratada no inventa pendiente',()=>{
  const r=getProjectSupplyState({},{needs:[{category:'vehiculos',identity:'V-1',offered:4}]});
  assert.equal(r.vehiculos[0].pending.value,SUPPLY_DATA_UNAVAILABLE);
});

test('empleado no recibe costos desde getStock',()=>{
  const row={id:'v',sociedad:'BROKING',tipo:'vehiculo',vin:'VIN-DEMO',costo:10,precioUnit:11,precioTotal:12,monto:13};
  const employee=getStock({}, {stock:[row]}, {role:'empleado'})[0];
  const admin=getStock({}, {stock:[row]}, {role:'admin'})[0];
  assert.equal(employee.costo,undefined);
  assert.equal(employee.precioUnit,undefined);
  assert.equal(employee.precioTotal,undefined);
  assert.equal(employee.monto,undefined);
  assert.equal(admin.costo,10);
});
