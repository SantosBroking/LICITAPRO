import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCommercial2027,commercialOperationType,projectHasQuote2027,nextCommercialKeyDate2027,buildQuoteSummary2027,QUOTE_SUMMARY_FIELDS,mergeCommercialQuoteRows } from './commercial2027.js';
import { calcCotizacion,newCotizacion } from './calc.js';

const NOW='2027-06-15T12:00:00.000Z';

test('Comercial clasifica solo por campos existentes y conserva Sin tipo sin mutar',()=>{
  const ps=Object.freeze([
    Object.freeze({id:'a',status:'prospecto',tipoOperacion:'Licitación pública',fechaPropuesta:'2027-06-20',cotizacion:{folio:'COT-A',partidas:[]}}),
    Object.freeze({id:'b',status:'evaluacion',tipoOperacion:'Venta privada',cotizacion:{partidas:[{activo:true,cantidad:1}]}}),
    Object.freeze({id:'c',status:'contrato',tipoOperacion:'Licitación pública',cotizacion:{}}),
    Object.freeze({id:'d',status:'analisis',cotizacion:{}}),
  ]);
  const snapshot=JSON.stringify(ps);
  const r=classifyCommercial2027(ps,NOW);
  assert.deepEqual(r.opportunities.map(p=>p.id),['a','b','d']);
  assert.deepEqual(r.tenders.map(p=>p.id),['a','c']);
  assert.deepEqual(r.projectQuotes.map(x=>x.projectId),['a','b']);
  assert.equal(commercialOperationType(ps[3]),'Sin tipo');
  assert.equal(JSON.stringify(ps),snapshot);
});

test('regla de presentación de cotización: folio o partida activa con cantidad',()=>{
  assert.equal(projectHasQuote2027({cotizacion:{folio:'X'}}),true);
  assert.equal(projectHasQuote2027({cotizacion:{partidas:[{activo:true,cantidad:2}]}}),true);
  assert.equal(projectHasQuote2027({cotizacion:{partidas:[{activo:true,cantidad:0},{activo:false,cantidad:5}]}}),false);
  assert.equal(projectHasQuote2027({}),false);
});

test('próxima fecha comercial usa únicamente fechas existentes futuras',()=>{
  const p={fechaAclaraciones:'2027-06-10',fechaPropuesta:'2027-06-18',fechaFallo:'2027-06-30'};
  assert.deepEqual(nextCommercialKeyDate2027(p,NOW),{label:'Propuesta',field:'fechaPropuesta',date:'2027-06-18',days:3});
});


test('panel resumen replica campo por campo calcCotizacion y usa faltantes existentes',()=>{
  const cot=newCotizacion('COT-TEST');
  cot.partidas[0]={...cot.partidas[0],activo:true,cantidad:2,costoMSMS:100,utilidadDeseada:25};
  const expected=calcCotizacion(cot),summary=buildQuoteSummary2027(cot);
  for(const field of QUOTE_SUMMARY_FIELDS) assert.equal(summary.values[field],expected[field],field);
  assert.ok(Array.isArray(summary.missingCosts));
});

test('lista unificada evita duplicar cotización ya vinculada',()=>{
  const projectQuotes=[
    {kind:'project',projectId:'p1',projectName:'P1',folio:'A'},
    {kind:'project',projectId:'p2',projectName:'P2',folio:'B'}
  ];
  const standalone=[
    {id:'q1',linkedProjectId:'p1',sociedad:'BROKING',clienteNombre:'Cliente',cotizacion:{folio:'A'}}
  ];
  const rows=mergeCommercialQuoteRows(projectQuotes,standalone);
  assert.equal(rows.filter(x=>x.projectId==='p1'||x.quoteId==='q1').length,1);
  assert.ok(rows.some(x=>x.projectId==='p2'));
});
