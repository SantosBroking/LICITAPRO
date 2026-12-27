import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {businessDate} from '../src/lib/business_dates.js';
import {randomUUID} from 'node:crypto';
const {chromium}=await import(pathToFileURL(process.env.LP_BROWSER_MODULE).href);
const origin='http://127.0.0.1:3017',pdf=process.argv[2],ref='LOTE-'+randomUUID().slice(0,8).toUpperCase();
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server']});
const errors=[];
const fresh=async()=>{
 const page=await browser.newPage({viewport:{width:1366,height:900},serviceWorkers:'block'});
 page.setDefaultTimeout(12000);page.setDefaultNavigationTimeout(60000);
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message);});
 page.on('dialog',d=>{console.log('DIALOG',d.message());d.dismiss();});
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin===origin&&!u.pathname.startsWith('/api/'))return r.continue();
  errors.push(u.hostname);return r.abort();
 });
 return page;
};
let page=await fresh();
const day=n=>new Date(Date.parse(businessDate())+n*86400000).toISOString().slice(0,10);
const ex=()=>page.locator('.ex');
const btn=name=>ex().getByRole('button',{name,exact:true});
const click=async name=>{await btn(name).first().click();};
const assertText=async text=>{await ex().getByText(text,{exact:false}).first().waitFor();};
const snap=async label=>{if(process.env.LP_SHOTS)await page.screenshot({path:process.env.LP_SHOTS+'/m2-'+label+'.png'});};
const action=async(label,values={},trigger)=>{
 if(trigger)await trigger.click();else await click(label);
 const form=page.locator('dialog[open] form');
 await form.waitFor();
 for(const [key,v] of Object.entries(values)){
  const f=form.locator('[name="'+key+'"]');
  if(key==='units'){for(const input of await f.all())await input.check();}
  else if(await f.evaluate(x=>x.tagName)==='SELECT')await f.selectOption(v);
  else await f.fill(String(v));
 }
 if(await form.locator('[type=file]').count())await form.locator('[type=file]').setInputFiles(pdf);
 const response=page.waitForResponse(r=>r.url()===origin+'/execution'&&r.request().method()==='POST');
 await form.locator('button.bp').click();
 const r=await response;
 if(!r.ok())throw Error(await r.text());
 await form.waitFor({state:'detached'});
 console.log('OK',label);
};
const login=async profile=>{
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('.demo-bar select').selectOption(profile)]);
 await ex().locator('nav').waitFor({timeout:45000});
};
try{
 await page.goto(origin+'/#planes');
 await btn('Nuevo plan').first().waitFor({timeout:45000});
 await action('Nuevo plan',{ref,name:'Flotilla '+ref,client:'Municipio de prueba',item:'Furgón',qty:3,cost:100000,price:150000,due:day(21),days:10});
 await action('Comparar otra propuesta',{name:'Otra agencia',cost:110000,price:160000});
 await action('Registrar adjudicación',{ref:'F-'+ref});
 await assertText('Programar capacidad');
 await click('Capacidad');
 await action('Definir capacidad',{from:day(0),to:day(2),limit:100,reason:'Tres turnos'});
 await action('Reservar capacidad',{reason:'Entrega comprometida'});
 await click('Compras');
 await action('Registrar propuesta',{supplier:'Proveedor lento',ref:'1',price:80000,freight:0,arrival:day(24),until:day(4)});
 await action('Registrar propuesta',{supplier:'Proveedor viable',ref:'2',price:101000,freight:6000,arrival:day(3),until:day(4)});
 await assertText('Fuera de plazo');
 assert.equal(await btn('Vincular OC firmada').count(),1);
 await snap('bids');
 await action('Vincular OC firmada',{folio:'OC-'+ref,due:day(8),reason:'Proveedor en plazo'});
 await action('Explicar desviación',{reason:'Flete extraordinario',measure:'Revisar tarifa antes de la siguiente compra'});
 await click('Capacidad');
 await assertText('precede a la llegada');
 await click('Almacén');
 await action('Recibir unidades',{vins:ref+'-1, '+ref+'-2',location:'Patio',ref:'Ingreso 1'});
 await action('Devolver',{ref:'Ajuste',reason:'Daño en puerta'});
 await action('Recibir unidades',{vins:ref+'-3, '+ref+'-4',location:'Patio',ref:'Ingreso 2'});
 await click('Expediente');
 await action('Agregar requisito',{name:'Constancia interna',stage:'Entrega'});
 await action('Cargar evidencia',{ref:'Constancia',until:day(90)});
 assert.equal(await btn('Revisar evidencia').count(),0);
 await click('Entrega');
 await assertText('Falta validar');
 assert.equal(await btn('Registrar entrega').count(),0);
 await click('Expediente');
 await login('demo-mauricio-admin');
 await action('Revisar evidencia',{result:'accept',reason:'Comprobada'});
 await click('Entrega');
 await action('Registrar entrega',{ref:'ACTA-'+ref,units:true});
 await click('Cobranza');
 await action('Registrar factura',{folio:'FACT-'+ref});
 await action('Registrar promesa',{date:day(5),reason:'Confirmación'});
 await action('Registrar cobro',{ref:'TR-'+ref,amount:200000});
 await assertText('250,000.00');
 await click('Caja');
 await action('Simular caja',{name:'Cobro tardío',initial:50000,delay:20,surge:0});
 await assertText('259,000.00');
 await snap('cash');
 const url=page.url();
 await page.close();
 page=await fresh();await page.goto(url);await ex().locator('nav').waitFor({timeout:45000});
 await assertText('259,000.00');
 for(const width of [1440,768,390,320]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1),'overflow '+width);
  if(width===390)await snap('mobile');
 }
 console.log('PASS · otro contexto de navegador, 4 anchos de pantalla, escenario recuperado');
 await page.setViewportSize({width:1366,height:900});
 await click('Cobranza');
 const [file]=await Promise.all([page.waitForEvent('download'),click('Descargar PDF')]);
 assert.deepEqual(readFileSync(await file.path()),readFileSync(pdf));
 await action('Registrar cobro',{ref:'TR2-'+ref});
 await action('Registrar pago',{ref:'OUT-'+ref});
 await click('Seguimiento');await assertText('Sin pendientes visibles');
 await login('demo-eduardo');
 assert.equal(await btn('Cobranza').count(),0);
 assert.equal(await btn('Caja').count(),0);
 assert.equal(await btn('Bitácora').count(),0);
 await click('Almacén');await assertText(ref+'-4');
 assert.equal(await btn('Devolver').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS · original idéntico, cobro final, pago externo, seguimiento cerrado, empleado sin finanzas',ref);
} catch(e){
 console.log((await page.locator('body').innerText()).slice(-1400));
 await snap('error');throw e;
}finally{await browser.close();}
