// LP-2027-QA-02 / P-04 — Cuentas por pagar: ausencia ≠ cero real ≠ saldo positivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getProjectEconomics2027 } from './economics2027.js';

const admin = { role:'admin' };
const cxp = finance2027 => getProjectEconomics2027({ id:'p', finance2027 }, {}, admin).D.cuentas_por_pagar;

test('QA-02 P-04 sin datos de pago → No disponible (no $0)', ()=>{
  const sinNada = cxp(undefined);
  assert.equal(sinNada.value, null);
  assert.equal(sinNada.reliability, 'no disponible');
  const soloCobro = cxp({ cashEvents:[{ type:'cobro', estimatedSubtotal:100, realSubtotal:null, realDate:'' }] });
  assert.equal(soloCobro.value, null);
  const pagoVacio = cxp({ cashEvents:[{ type:'pago', estimatedSubtotal:null, realSubtotal:null, realDate:'' }] });
  assert.equal(pagoVacio.value, null);
});

test('QA-02 P-04 cero real capturado → $0', ()=>{
  const r = cxp({ cashEvents:[{ type:'pago', estimatedSubtotal:0, realSubtotal:null, realDate:'' }] });
  assert.equal(r.value, 0);
  assert.notEqual(r.reliability, 'no disponible');
});

test('QA-02 P-04 saldo positivo sin cambio de definición (estimado − real)', ()=>{
  const r = cxp({ cashEvents:[{ type:'pago', estimatedSubtotal:800, realSubtotal:300, realDate:'2026-10-01' }] });
  assert.equal(r.value, 500);
});
