// Same five VINs, from an open order to the fifth receipt, in Chromium.
// The original workflow remains available in the inventory section.
import {strict as assert} from 'node:assert';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {businessDate} from '../src/lib/business_dates.js';
const {chromium}=await import(pathToFileURL(process.env.LP_BROWSER_MODULE).href);
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server']});
const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1366,height:900}});
const url='http://127.0.0.1:3017',pdf=process.argv[2],key='TIME-'+randomUUID().slice(0,8).toUpperCase();
const vins=[1,2,3,4,5].map(i=>key+'-'+i);
const today=businessDate(),date=new Date(Date.parse(today)+30*86400000).toISOString().slice(0,10);
const btn=name=>page.getByRole('button',{name,exact:true}).first();
const field=key=>page.locator('dialog[open] [name="'+key+'"]');
const order=async(label,data)=>{
 await btn(label).click();
 for(const [k,v] of Object.entries(data))await field(k).fill(v);
 if(await field('pdf').count())await field('pdf').setInputFiles(pdf);
 await page.locator('dialog[open] button.bp').click();
 await page.locator('dialog[open]').waitFor({state:'detached'});
};
try{
 await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
 await page.goto(url,{timeout:60000});
 await page.locator('.sidebar nav button').filter({hasText:'Inventario'}).click();
 await btn('Compras').click();
 await page.getByText(/OC-SIM-040/).first().click();
 await btn('Recibir vehículo').waitFor();
 const start=performance.now();
 for(const [i,vin] of vins.entries()){
  await btn('Recibir vehículo').click();
  await page.getByLabel('Partida de la orden').selectOption({index:1});
  for(const [label,v] of [['VIN',vin],['Ubicación de ingreso','Patio'],['Referencia del comprobante','REC-05']])
   await page.getByLabel(label,{exact:true}).fill(v);
  await btn('Confirmar ingreso').click();
  await page.getByText('recibido '+(i+1)+' · pendiente',{exact:false}).first().waitFor();
 }
 const before=performance.now()-start;
 console.log('Legacy 5 VIN · 5 formularios, 5 selecciones, 15 campos, 5 envíos · ms',Math.round(before));
 await page.locator('.sidebar nav button').filter({hasText:'Planes de ejecución'}).click();
 await order('Nuevo plan',{ref:key,name:key,client:'Ejemplo',item:'Transporte',qty:'5',cost:'310000',price:'430000',due:date});
 await order('Registrar adjudicación',{ref:key});
 await btn('Compras').click();
 await order('Registrar propuesta',{supplier:'Ejemplo',ref:key,price:'310000',arrival:date,until:date});
 await order('Vincular OC firmada',{folio:key,due:date,reason:'Prueba'});
 await btn('Almacén').click();
 await btn('Recibir unidades').waitFor();
 const t=performance.now();
 await order('Recibir unidades',{vins:vins.join(', '),location:'Patio',ref:'REC-05'});
 await page.getByText(vins[4],{exact:false}).first().waitFor();
 const after=performance.now()-t;
 assert.equal(await page.locator('.ex').getByRole('button',{name:'Devolver',exact:true}).count(),5);
 console.log('Plan 5 VIN · 1 formulario, 0 selecciones, 3 campos, 1 envío · ms',Math.round(after));
 console.log('Medición de automatización local, sin tiempos humanos ni preparación previa.');
} finally{await browser.close();}
