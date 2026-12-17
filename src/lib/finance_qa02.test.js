// LP-2027-QA-02 / P-03 — negativos de caja e indirectos fuera del cálculo; rechazo en el campo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { financeTotals2027, validateFinance2027, acceptNonNegativeInput2027, isNegativeInputAttempt2027 } from './finance_model2027.js';
import { getProjectEconomics2027 } from './economics2027.js';

const admin = { role:'admin' };
const cobro = (s,d) => ({ type:'cobro', estimatedSubtotal:s, realSubtotal:s, realDate:d });
const pago = (s,d) => ({ type:'pago', estimatedSubtotal:s, realSubtotal:s, realDate:d });

test('QA-02 P-03 cobro −500 no contribuye y se reporta', ()=>{
  const f = { cashEvents:[cobro(-500,'2026-10-05')] };
  const t = financeTotals2027(f);
  assert.equal(t.realCollections.subtotal, 0);
  assert.equal(t.estimatedCollections.subtotal, 0);
  assert.equal(t.capitalInvestedSubtotal, 0);
  assert.match(validateFinance2027(f).issues.join(' | '), /Monto real de caja no puede ser negativo/);
});

test('QA-02 P-03 pago −1000 no contribuye a capital, CxP ni capital promedio', ()=>{
  const f = { cashEvents:[pago(-1000,'2026-10-01'), pago(200,'2026-10-02')] };
  const t = financeTotals2027(f);
  assert.equal(t.realPayments.subtotal, 200);
  assert.equal(t.estimatedPayments.subtotal, 200);
  assert.equal(t.capitalInvestedSubtotal, 200);
  assert.equal(t.accountsPayableSubtotal, 0);
  assert.equal(validateFinance2027(f).ok, false);
});

test('QA-02 P-03 indirecto negativo no reduce costo ni infla utilidad', ()=>{
  const f = { indirectCosts:[{ subtotal:-20000 }, { subtotal:5000 }], cashEvents:[cobro(100000,'2026-11-01')] };
  const t = financeTotals2027(f);
  assert.equal(t.indirectCosts.subtotal, 5000);
  const e = getProjectEconomics2027({ id:'p', finance2027:f }, {}, admin);
  assert.equal(e.C.utilidad_real.value, 95000);
  assert.match(validateFinance2027(f).issues.join(' | '), /Gasto indirecto no puede ser negativo/);
});

test('QA-02 P-03 combinación de negativos no contamina capital ni utilidad', ()=>{
  const f = {
    inventoryHistoricalCost:-100, inventoryAssignedDate:'2026-10-01',
    otherDisbursements:[{ subtotal:-50, realDate:'2026-10-02' }],
    returnEvents:[{ subtotal:-10, effectiveDate:'2026-10-03' }],
    bondEvents:[{ subtotal:-5, issuedDate:'2026-10-03' }],
    funding:[{ fundingSource:'x', financialCostReal:-7 }],
    cashEvents:[pago(-1000,'2026-10-01'), cobro(-500,'2026-10-05')],
    indirectCosts:[{ subtotal:-20000 }],
  };
  const t = financeTotals2027(f);
  assert.equal(t.capitalInvestedSubtotal, 0);
  assert.equal(t.realProjectCostSubtotal, 0);
  assert.equal(t.realIncomeSubtotal, 0);
  assert.equal(t.accountsPayableSubtotal, 0);
  assert.equal(t.capitalAverageSubtotal, null);
  const e = getProjectEconomics2027({ id:'neg', finance2027:f }, {}, admin);
  assert.equal(e.C.utilidad_real.value, null);
  assert.equal(validateFinance2027(f).ok, false);
});

test('QA-02 P-03 el campo numérico rechaza negativos e inválidos sin bloquear lo válido', ()=>{
  assert.equal(acceptNonNegativeInput2027('-5'), false);
  assert.equal(acceptNonNegativeInput2027('-0.01'), false);
  assert.equal(acceptNonNegativeInput2027('', true), false);   // "-" a medio escribir (badInput)
  assert.equal(acceptNonNegativeInput2027('abc'), false);
  assert.equal(acceptNonNegativeInput2027(''), true);          // borrar el campo sigue permitido
  assert.equal(acceptNonNegativeInput2027('0'), true);
  assert.equal(acceptNonNegativeInput2027('1500.50'), true);
});

test('QA-04 UX-P03 detecta el intento negativo completo antes de persistir dígitos',()=>{
 assert.equal(isNegativeInputAttempt2027('-'),true);
 assert.equal(isNegativeInputAttempt2027('-500'),true);
 assert.equal(isNegativeInputAttempt2027(' -0.01'),true);
 assert.equal(isNegativeInputAttempt2027('500'),false);
 assert.equal(isNegativeInputAttempt2027(''),false);
});
