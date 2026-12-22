// LP-2027-QA-04A / QA-D4b — el ROIC anualizado no se muestra mientras el periodo
// mínimo de anualización siga pendiente de decisión Santiago + Mau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getProjectEconomics2027 } from './economics2027.js';

const admin = { role:'admin' };
const REASON = 'Periodo mínimo para anualización pendiente de validación Santiago + Mau';
const iso = d => d.toISOString().slice(0,10);

for (const days of [1,5,30,365]) {
  test(`QA-D4b ${days} días: ROIC anualizado No disponible; ROIC simple sin cambio`, ()=>{
    const start = new Date('2027-01-01T00:00:00Z'), end = new Date(start.getTime()+days*86400000);
    const e = getProjectEconomics2027({ id:'r'+days,
      ordenesCompra:[{ocStateV2:'confirmada', id:'oc1', partidas:[{ cantidad:1, precioUnit:1000000,ivaBasis:'mas_iva' }] }],
      finance2027:{ financialCloseConfirmed:true, financialCloseDate:iso(end),
        cashEvents:[
          { type:'pago', realSubtotal:1000000, realDate:iso(start), obligationRef:'oc1' },
          { type:'cobro', realSubtotal:1100000, realDate:iso(end) },
        ] } }, {}, admin);
    const a = e.E.rentabilidad_capital_anualizada;
    assert.equal(a.value, null);
    assert.equal(a.reliability, 'no disponible');
    assert.equal(a.note, REASON);
    assert.equal(a.basis.capitalAverageDays, days);
    assert.equal(a.basis.capitalAverageSubtotal, 1000000);
    assert.equal(e.E.rentabilidad_capital.value, 0.1); // utilidad final / capital máximo expuesto
  });
}

test('QA-D4b sin umbral numérico de días en el código de anualización', ()=>{
  const src = readFileSync(new URL('./economics2027.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /capitalAverageDays\s*(?:>=|<=|>|<)\s*\d/, 'umbral numérico reintroducido sin decisión QA-D4b');
  assert.doesNotMatch(src, /m[ií]nimo\s+\d+\s*d[ií]as/i, 'texto de umbral reintroducido sin decisión QA-D4b');
  assert.match(src, /QA-D4b/);
});
