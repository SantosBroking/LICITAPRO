import test from 'node:test';import assert from 'node:assert/strict';
import {calcCotizacion,newCotizacion} from './calc.js';
import {buildQuoteProfitV2,changeProjectionRatioV2,explicitProjectionDefaultsV2} from './quote_profit_v2.js';
const base=()=>({...newCotizacion('COT-B7-DEMO'),partidas:[{id:'P1',activo:true,cantidad:1,costoMSMS:600000,modoPrecio:'Techo presupuestal',techo:660000}],equipo:[],servicios:[],retornos:[],fianzas:[],pctIvaUtil:.5,pctIvaSat:.5,ivaSelectivo:true});
const close=(a,b)=>assert.ok(Math.abs(a-b)<.011, a+' != '+b);
test('B7 blueprint COT-01: before VAT 51,724, internal 55,862; one unit exactly equals total',()=>{
 const c=base(),before=JSON.stringify(c),r=buildQuoteProfitV2(c);
 assert.equal(Math.round(r.totals.profitBeforeVat),51724);assert.equal(Math.round(r.totals.projectedProfit),55862);assert.equal(Math.round(r.fiscal.vatDifference),8276);assert.equal(r.rows[0].projectedPerUnit,r.totals.projectedProfit);assert.equal(JSON.stringify(c),before);
 assert.equal(Math.round(r.totals.assumption),4138);
});
test('B7 multi-part + services + VAT costs: rows reconcile to canonical totals',()=>{
 const c=base();c.partidas.push({id:'P2',activo:true,cantidad:3,costoMSMS:300000,modoPrecio:'Utilidad deseada $',utilidadDeseada:20000});
 c.equipo=[{usar:true,costoConIVA:1160,llevaIVA:true,cnts:[1,2]}];c.servicios=[{id:'s',usar:true,cantidad:2,costoUnitario:1160,precioUnitario:2320,llevaIVA:true}];c.retornos=[{activo:true,base:'Monto fijo por unidad',valor:100,llevaIVA:false}];c.fianzas=[{activo:true,base:'% sobre venta c/IVA',valor:1,llevaIVA:true}];
 const r=buildQuoteProfitV2(c),calc=calcCotizacion(c);
 close(r.rows.reduce((s,x)=>s+x.projectedProfit,0),r.totals.projectedProfit);close(r.rows.reduce((s,x)=>s+x.profitBeforeVat,0),r.totals.profitBeforeVat);close(r.totals.projectedProfit,calc.utilNeta);
 close(r.rows.reduce((s,x)=>s+x.costBeforeVat,0),r.totals.costBeforeVat);close(r.fiscal.vatPotentialCredit,calc.ivaAcreditable+calc.ivaServ);
 assert.equal(r.rows.length,3);assert.equal(r.rows[2].qty,2);
});
test('B7 solo equipo fixed target, no vehicles, and zero-percent new edits',()=>{
 const c=base();c.soloEquipo=true;c.modoEquipo='monto';c.montoGanar=15000;c.partidas=[];c.equipo=[{usar:true,cantidadGlobal:3,costoConIVA:1160,llevaIVA:true}];
 const r=buildQuoteProfitV2(c);close(r.rows[0].projectedProfit,r.totals.projectedProfit);assert.equal(r.rows[0].qty,3);
 const zero=changeProjectionRatioV2(c,0);assert.equal(zero.ivaSelectivo,false);assert.equal(buildQuoteProfitV2(zero).totals.assumption,0);
 assert.throws(()=>changeProjectionRatioV2(c,101));assert.equal(explicitProjectionDefaultsV2({}).pctIvaUtil,.5);
});

test('B7 old frozen snapshots remain unchanged and independently verifiable',async()=>{
 const {buildFrozenVersion2027,verifyFrozenVersion2027}=await import('./quote_version_model2027.js');
 const old=buildFrozenVersion2027({cot:{...base(),quoteUid:'b7-synthetic'},number:1,frozenAt:'2026-12-22T12:00:00Z',frozenBy:'demo',pdfContext:{},pdfClienteHtml:'legacy frozen PDF'});
 const before=JSON.stringify(old);
 const changed=changeProjectionRatioV2(old.snapshot.cot,20);
 const newer=buildFrozenVersion2027({cot:changed,number:2,frozenAt:'2026-12-22T12:01:00Z',frozenBy:'demo',pdfContext:{},pdfClienteHtml:'new frozen PDF'});
 assert.equal(JSON.stringify(old),before);assert.equal(old.snapshot.cot.pctIvaUtil,.5);assert.equal(newer.snapshot.cot.pctIvaUtil,.2);
 assert.equal(verifyFrozenVersion2027(old).ok,true);assert.equal(verifyFrozenVersion2027(newer).ok,true);
});