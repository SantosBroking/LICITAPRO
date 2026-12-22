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
