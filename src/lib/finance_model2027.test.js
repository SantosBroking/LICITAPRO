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


test('retorno real agrega facturero 4% sobre subtotal sin IVA y sin inventar IVA al facturero',()=>{
 const x=financeTotals2027({
  returnEvents:[{id:'r1',subtotal:1000,effectiveDate:'2027-01-10'}]
 });
 assert.deepEqual(x.returns,{subtotal:1000,iva:160,total:1160});
 assert.deepEqual(x.returnCashoutCost,{subtotal:40,iva:0,total:40});
});

test('fianza se reconoce completa al emitir e intercompañía queda separada',()=>{
 const x=financeTotals2027({
  bondEvents:[{id:'b1',subtotal:100,issuedDate:'2027-01-03'}],
  intercompany:[
   {id:'i1',direction:'cost',subtotal:50,realDate:'2027-01-04'},
   {id:'i2',direction:'income',subtotal:20,realDate:'2027-01-05'}
  ]
 });
 assert.equal(x.bonds.subtotal,100);
 assert.equal(x.intercompanyCost.subtotal,50);
 assert.equal(x.intercompanyIncome.subtotal,20);
});

test('capital promedio usa trayectoria fechada y exige fecha para inventario',()=>{
 const x=financeTotals2027({
  cashEvents:[
   {type:'pago',realSubtotal:2000,realDate:'2027-01-01'},
   {type:'cobro',realSubtotal:1500,realDate:'2027-01-11'}
  ],
  inventoryHistoricalCost:100,
  inventoryAssignedDate:'2027-01-01',
  otherDisbursements:[{subtotal:50,realDate:'2027-01-02'}]
 });
 assert.equal(x.capitalInvestedSubtotal,650);
 assert.equal(x.capitalAverageDays,10);
 assert.equal(x.capitalAverageSubtotal,2145);
});


test('importes negativos se rechazan y no contaminan capital/costos',()=>{
 const finance={
  inventoryHistoricalCost:-0.74,
  otherDisbursements:[{subtotal:-100,realDate:'2027-01-01'}],
  returnEvents:[{subtotal:-50,effectiveDate:'2027-01-02'}],
  bondEvents:[{subtotal:-25,issuedDate:'2027-01-03'}],
  funding:[{fundingSource:'X',financialCostReal:-10}]
 };
 const v=validateFinance2027(finance);
 assert.equal(v.ok,false);
 assert.match(v.issues.join(' | '),/Inventario histórico no puede ser negativo/);
 const x=financeTotals2027(finance);
 assert.equal(x.inventoryHistoricalCost.subtotal,0);
 assert.equal(x.otherDisbursements.subtotal,0);
 assert.equal(x.returns.subtotal,0);
 assert.equal(x.bonds.subtotal,0);
 assert.equal(x.financialCostReal,0);
 assert.equal(x.capitalInvestedSubtotal,0);
});
