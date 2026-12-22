import test from 'node:test';
import assert from 'node:assert/strict';
import { alertLevel, daysUntil } from './utils.js';
import { getProjectDateAlerts } from './date_alerts.js';

test('date_alerts conserva la salida legacy del Dashboard',()=>{
  const d=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  const p={id:'p',fechaAclaraciones:d(2),fechaPropuesta:d(6),fechaFallo:d(20),fechaContrato:'',alertasDescartadas:[]};
  const legacy=[];
  [['Aclaraciones',p.fechaAclaraciones],['Propuesta',p.fechaPropuesta],['Fallo',p.fechaFallo],['Contrato',p.fechaContrato]].forEach(([label,date])=>{
    const level=alertLevel(date),key=label+'|'+date;
    if(level&&!p.alertasDescartadas.includes(key)) legacy.push({label,date,level,days:daysUntil(date)});
  });
  assert.deepEqual(getProjectDateAlerts(p).map(({label,date,level,days})=>({label,date,level,days})),legacy);
});

import { businessDate, businessDaysUntil, formatBusinessDate } from './business_dates.js';
import { daysUntilAt } from './date_alerts.js';
test('B1: 18 dic a 21 dic son tres días civiles CDMX',()=>{
  assert.equal(daysUntilAt('2026-12-18','2026-12-21T23:59:00-06:00'),-3);
  assert.equal(businessDate('2026-12-22T03:00:00Z'),'2026-12-21');
  assert.equal(businessDaysUntil('2026-12-21','2026-12-22T03:00:00Z'),0);
  assert.equal(businessDaysUntil('2026-02-30','2026-12-21'),null);
  assert.equal(businessDaysUntil('','2026-12-21'),null);
  assert.equal(formatBusinessDate('2026-12-21'),'21 dic 2026');
});
