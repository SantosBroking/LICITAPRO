import test from 'node:test';
import assert from 'node:assert/strict';
import {IVA_RATE_2027,moneyBreakdownFromSubtotal,purchaseOrderTotals2027,returnCashoutCost2027,flowSpecialCosts2027,canReadEconomics2027,canWriteEconomics2027} from './financial_rules2027.js';

test('P03-06 IVA centralizado 16% y desglose subtotal IVA total',()=>{
 assert.equal(IVA_RATE_2027,0.16);
 assert.deepEqual(moneyBreakdownFromSubtotal(100),{subtotal:100,iva:16,total:116});
});

test('P03-06 OC precioUnit es sin IVA',()=>{
 const x=purchaseOrderTotals2027([{folio:'OC-1',partidas:[{cantidad:2,precioUnit:100}]}]);
 assert.equal(x.subtotal,200); assert.equal(x.iva,32); assert.equal(x.total,232);
 assert.equal(x.orders[0].baseIva,'precioUnit sin IVA');
});

test('P03-06 facturero cuesta 4% del subtotal antes de IVA',()=>{
 const x=returnCashoutCost2027(1000);
 assert.equal(x.cost,40);
});

test('P03-06 F08 usa totales resueltos por calc y no campo monto',()=>{
 const x=flowSpecialCosts2027({}, {totalRetornos:116,totalFianzas:58});
 assert.deepEqual(x,{returnsTotal:116,bondsTotal:58});
});

test('P03-06 permisos Economía separan lectura y escritura',()=>{
 assert.equal(canReadEconomics2027({role:'empleado',permissions:{economics_read:true}}),true);
 assert.equal(canWriteEconomics2027({role:'empleado',permissions:{economics_read:true}}),false);
 assert.equal(canWriteEconomics2027({role:'empleado',permissions:{economics_write:true}}),true);
});
