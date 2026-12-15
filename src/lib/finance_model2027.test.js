import test from 'node:test';
import assert from 'node:assert/strict';
import {financeTotals2027,validateFinance2027,subtotalBreakdown2027} from './finance_model2027.js';

test('P03-06 contrato y caja mantienen subtotal IVA total separados',()=>{
 const x=financeTotals2027({
  contractValue:{subtotal:1000},
  cashEvents:[
   {type:'cobro',estimatedSubtotal:1000,estimatedDate:'2027-01-10',realSubtotal:500,realDate:'2027-01-12'},
   {type:'pago',estimatedSubtotal:300,estimatedDate:'2027-01-05',realSubtotal:200,realDate:'2027-01-06'}
  ]
 });
 assert.deepEqual(x.contract,{subtotal:1000,iva:160,total:1160});
 assert.deepEqual(x.realCollections,{subtotal:500,iva:80,total:580});
 assert.deepEqual(x.realPayments,{subtotal:200,iva:32,total:232});
 assert.equal(x.accountsReceivableSubtotal,500);
 assert.equal(x.accountsPayableSubtotal,100);
});

test('P03-06 capital invertido = pagos - cobros + inventario + otros',()=>{
 const x=financeTotals2027({
  cashEvents:[
   {type:'pago',realSubtotal:1000,realDate:'2027-01-01'},
   {type:'cobro',realSubtotal:300,realDate:'2027-01-02'}
  ],
  inventoryHistoricalCost:200,
  otherDisbursements:[{subtotal:50}]
 });
 assert.equal(x.capitalInvestedSubtotal,950);
});

test('P03-06 fondeo usa costo real capturado, no tasa genérica calculada',()=>{
 const x=financeTotals2027({funding:[
  {fundingSource:'Línea A',principal:1000,rateOrCost:18,startDate:'2027-01-01',financialCostReal:37.5}
 ]});
 assert.equal(x.financialCostReal,37.5);
});

test('P03-06 monto real exige fecha real y viceversa',()=>{
 assert.equal(validateFinance2027({cashEvents:[{type:'cobro',realSubtotal:10,realDate:''}]}).ok,false);
 assert.equal(validateFinance2027({cashEvents:[{type:'cobro',realSubtotal:10,realDate:'2027-01-01'}]}).ok,true);
});

test('desglose nulo no se representa como cero',()=>{
 assert.equal(subtotalBreakdown2027(null),null);
});


test('techo es opcional y oferta se mantiene separada del adjudicado',()=>{
 const x=financeTotals2027({
  ceilingValue:null,
  offerValue:{subtotal:900},
  contractValue:{subtotal:850}
 });
 assert.equal(x.ceiling,null);
 assert.deepEqual(x.offer,{subtotal:900,iva:144,total:1044});
 assert.deepEqual(x.contract,{subtotal:850,iva:136,total:986});
});
