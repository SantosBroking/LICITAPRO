// B3: exact PR source served locally, synthetic data only, no Vercel or Supabase credentials.
// Run on existing public GitHub CI runner; Playwright is installed in a temporary directory.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['--check','src/views/Cotizacion.js'],{stdio:'inherit'});
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.LP_BROWSER_MODULE).href);
const root=process.cwd();
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname.startsWith('/api/')){res.writeHead(503);res.end('Demo API must remain intercepted');return;}
  const file=resolve(root,'.'+(pathname==='/'?'/index.html':decodeURIComponent(pathname)));
  if(!file.startsWith(root+sep)||!(await stat(file)).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});
  res.end(await readFile(file));
 }catch(e){res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const offline=process.env.LP_LOCAL_PREVIEW==='1';
const origin='http://127.0.0.1:'+(offline?3000:server.address().port);
let browser;
const errors=[],blocked=[];
try{
 browser=await chromium.launch({...(offline?{executablePath:'/usr/bin/chromium'}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin&&!u.pathname.startsWith('/api/'))return route.continue();
  if(!offline&&['esm.sh','cdn.jsdelivr.net'].includes(u.hostname)&&u.protocol==='https:')return route.continue();
  blocked.push(u.hostname+u.pathname);return route.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',e=>{errors.push(e.message);console.log('BROWSER ERROR:',e.message);});
 page.on('dialog',d=>d.dismiss());
 const switchProfile=async(id)=>{
  const selector=page.locator('select').filter({has:page.locator('option[value="demo-santiago"]')}).first();
  await selector.waitFor({state:'visible',timeout:45000});
  if(await selector.inputValue()!==id){
   await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),selector.selectOption(id)]);
  }
  await page.locator('aside.sidebar .sidebar-footer summary').waitFor({state:'visible',timeout:45000});
  await page.waitForFunction(expected=>Array.from(document.querySelectorAll('select')).some(s=>s.value===expected&&s.querySelector('option[value="demo-santiago"]')),id);
 };
 const nav=async(label)=>page.locator('aside.sidebar nav button').filter({hasText:label}).first().click();
 const inbox=async()=>{
  await nav('Mi trabajo');
  await page.getByRole('button',{name:'Inbox',exact:true}).click();
  await page.getByRole('button',{name:'+ Nueva petición',exact:true}).waitFor({state:'visible',timeout:30000});
 };
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await switchProfile('demo-santiago');
 await page.getByText('PREVIEW AISLADO — DATOS FICTICIOS — SIN CONEXIÓN A PRODUCCIÓN',{exact:true}).waitFor();
 // Seed one request via the app's own local network adapter, not via a remote server.
 const created=await page.evaluate(async()=>{
  const r=await fetch('/api/inbox-create',{method:'POST',body:JSON.stringify({type:'proyecto_nuevo',project_id:'demo-broking-01',title:'B3 UI exclusivo',assigned_to:'wrong@demo.local'})});
  return r.json();
 });
 assert.equal(created.ok,true);assert.equal(created.item.assigned_to,'santiago@demo.local');
 const card=()=>page.locator('.card').filter({hasText:'B3 UI exclusivo'}).last();
 for(const role of ['demo-mauricio-admin','demo-luis-eduardo','demo-otro-admin','demo-santiago']){
  await switchProfile(role);
  await inbox();
  await page.getByText('B3 UI exclusivo',{exact:true}).waitFor({state:'visible',timeout:30000});
  await page.getByText('B3 UI exclusivo',{exact:true}).click();
  const approval=card().getByRole('button',{name:'Aprobar',exact:true});
  assert.equal(await approval.count(),role==='demo-santiago'?1:0,role+' approval button');
  if(role==='demo-santiago'){
   await approval.click();
   await page.waitForFunction(id=>{
    return import('/src/demo/client.js').then(m=>m.getDemoState().tables.inbox_items.find(x=>x.id===id)?.status==='aprobado');
   },created.item.id);
  }
  console.log('B3 browser profile verified: '+role);
 }
 await switchProfile('demo-victoria');
 await nav('Mi trabajo');
 await page.getByRole('button',{name:'Inbox',exact:true}).click();
 await page.getByText('Mis pendientes',{exact:true}).waitFor({state:'visible',timeout:30000});
 assert.equal(await page.getByText('B3 UI exclusivo',{exact:true}).count(),0);
 // B4: seed a draft and submit through demo API. Then sign using the actual UI.
 await switchProfile('demo-santiago');
 const ocId='OC-B4-UI-DEMO';
 await page.evaluate(async(id)=>{
   const m=await import('/src/demo/client.js'),state=m.getDemoState(),p=state.tables.projects.find(x=>x.id==='demo-broking-01').data;
   const oc={id,folio:id,ocStateV2:'borrador',createdByV2:'demo-santiago',ocHistoryV2:[],proveedor:'Proveedor demo',partidas:[{id:'h',vehiculo:'Hilux demo',cantidad:1,precioUnit:620900,ivaBasis:'incluye_iva',subtotal:535258.62,iva:85641.38,total:620900}]};
   const save=async payload=>{const r=await fetch('/api/save-project',{method:'POST',body:JSON.stringify({entity:'project',payload})});const j=await r.json();if(!j.ok)throw Error(j.error);return j.project;};
   const q=await save({...p,ordenesCompra:[...(p.ordenesCompra||[]),oc]});
   const {transitionOCV2}=await import('/src/lib/oc_v2.js');await save(transitionOCV2(q,id,'firma',{id:'demo-santiago',name:'Santiago',email:'santiago@demo.local',role:'admin'}));
 },ocId);
 await page.reload({waitUntil:'domcontentloaded'});await switchProfile('demo-santiago');
 await nav('Inicio');await page.locator('.op-stat.decisions').click();await page.getByText(new RegExp(ocId)).first().waitFor({state:'visible',timeout:30000});
 await nav('Mi trabajo');await page.getByRole('button',{name:'Mi cola',exact:true}).click();await page.getByText(new RegExp(ocId)).first().waitFor({state:'visible'});
 await inbox();await page.getByText(new RegExp(ocId)).first().waitFor({state:'visible'});
 await page.getByRole('button',{name:'Firmas',exact:true}).click();
 const pending=page.locator('section.card').filter({hasText:'Órdenes de compra por firmar'});
 const row=pending.locator('div').filter({hasText:ocId}).filter({has:page.locator('input[type=file]')}).last();
 await row.locator('input[type=file]').setInputFiles({name:'firmada-demo.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\\nDemo fixture')});
 await page.waitForFunction(id=>import('/src/demo/client.js').then(m=>m.getDemoState().tables.projects.find(x=>x.id==='demo-broking-01').data.ordenesCompra.find(o=>o.id===id)?.ocStateV2==='confirmada'),ocId);
 await pending.getByText(ocId,{exact:true}).waitFor({state:'detached'});
 await inbox();await page.getByText(new RegExp(ocId+'.*Confirmada')).first().waitFor({state:'visible'});
 await nav('Mi trabajo');await page.getByRole('button',{name:'Mi cola',exact:true}).click();assert.equal(await page.getByText(new RegExp(ocId)).count(),0);
 console.log('B4 UI PASS: OC disappears from Firmas and pending work, Inbox reads confirmed state.');
 // B5 browser: create isolated prospect, advance through actual UI and verify double closure.
 const projectName='B5 CICLO UI DEMO';
 await page.evaluate(async name=>{
  const r=await fetch('/api/save-project',{method:'POST',body:JSON.stringify({entity:'project',payload:{id:'b5-ui-cycle',name,status:'prospecto',tipoOperacion:'Venta privada',montoEstimado:1000}})});
  const j=await r.json();if(!j.ok)throw Error(j.error);
 },projectName);
 await page.reload({waitUntil:'domcontentloaded'});await switchProfile('demo-santiago');await nav('Proyectos');
 const control=page.getByLabel('Estado de '+projectName,{exact:true}).filter({visible:true}).first();
 await control.waitFor({state:'visible'});
 const accept=d=>d.accept();
 page.removeAllListeners('dialog');page.on('dialog',accept);
 for(const to of ['analisis','preparacion','aclaraciones','presentada','evaluacion','ganada','contrato','entrega','facturado','cobrado']){
  await control.selectOption(to);
  await page.waitForFunction(s=>import('/src/demo/client.js').then(m=>m.getDemoState().tables.projects.find(x=>x.id==='b5-ui-cycle').data.status===s),to);
  await control.waitFor({state:'visible'});
 }
 assert.equal(await control.locator('option[value="cerrado"]').count(),0);
 const row5=control.locator('..');
 await row5.getByText('Confirmaciones de cierre',{exact:true}).click();
 await row5.getByLabel('Operación terminada').check();assert.equal(await control.locator('option[value="cerrado"]').count(),0);
 await row5.getByLabel('Cierre financiero confirmado').check();await control.selectOption('cerrado');
 await page.waitForFunction(()=>import('/src/demo/client.js').then(m=>m.getDemoState().tables.projects.find(x=>x.id==='b5-ui-cycle').data.status==='cerrado'));
 const events=await page.evaluate(()=>import('/src/demo/client.js').then(m=>m.readDemoAudit().filter(x=>x.entityId==='b5-ui-cycle'&&x.changes.some(c=>c.field==='data.status')).length));
 assert.equal(events,11);
 console.log('B5 UI PASS: full project lifecycle with audit and both closure confirmations.');
 // B6: exercise actual PDF builder in browser; unrelated global fiscal config must never appear.
 const pdf=await page.evaluate(async()=>{
  const {buildCotizacionClienteHTML}=await import('/src/lib/pdf_export.js');
  const {calcCotizacion}=await import('/src/lib/calc.js');
  const {getDemoState}=await import('/src/demo/client.js');
  const p=getDemoState().tables.projects.find(x=>x.id==='demo-broking-01').data;
  const cot={...p.cotizacion,partidas:(p.cotizacion?.partidas||[]).map(x=>({...x,vehiculoId:'',foto:''})),equipo:[],emitterIdV2:'demo-company-sathri',desgloseComercial:{enabled:false}};
  const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jW8sAAAAASUVORK5CYII=';
  const companyObj={id:'demo-company-sathri',name:'SATHRI',razonSocial:'SATHRI-B6-EMISORA',rfc:'B6-RFC-SATHRI',address:'DOMICILIO-B6-SATHRI',correo:'b6@example.invalid',logo,pdfFooterV2:'PIE-B6-SATHRI'};
  const args={project:p,cot,calc:calcCotizacion(cot),config:{empresa:{rfc:'GLOBAL-FALLBACK-B6'}},companyObj};
  const result=await buildCotizacionClienteHTML(args);
  let rejected=false;try{await buildCotizacionClienteHTML({...args,companyObj:{...companyObj,rfc:''}});}catch(e){rejected=e.message.includes('RFC');}
  return {html:result.html,rejected};
 });
 assert.ok(pdf.html.includes('B6-RFC-SATHRI')&&pdf.html.includes('PIE-B6-SATHRI')&&pdf.html.includes('DOMICILIO-B6-SATHRI'));assert.ok(!pdf.html.includes('GLOBAL-FALLBACK-B6'));assert.ok(pdf.rejected);
 await nav('Directorio');await page.getByText('Directorio de empresas',{exact:true}).waitFor();
 await page.getByText('SATHRI',{exact:true}).filter({visible:true}).last().click();
 await page.getByText('Mis recordatorios privados',{exact:true}).waitFor();
 await page.getByPlaceholder('Recordatorio',{exact:true}).fill('B6-RECORDATORIO-PRIVADO');
 await page.getByRole('button',{name:'Guardar recordatorio',exact:true}).click();
 await page.waitForFunction(()=>import('/src/demo/client.js').then(m=>(m.getDemoState().meta.directoryRemindersV2||[]).some(r=>r.owner_id==='demo-santiago'&&r.data.text==='B6-RECORDATORIO-PRIVADO')));
 await page.getByText('Guardado solo para ti',{exact:true}).waitFor();
 await page.getByText('B6-RECORDATORIO-PRIVADO · Sin fecha',{exact:true}).waitFor();
 await switchProfile('demo-mauricio-admin');await nav('Directorio');
 await page.getByText('SATHRI',{exact:true}).filter({visible:true}).last().click();
 await page.getByText('Mis recordatorios privados',{exact:true}).waitFor();
 const otherReminders=await page.evaluate(async()=>{const r=await fetch('/api/save-company',{method:'POST',body:JSON.stringify({entity:'directory_reminder',payload:{action:'list'}})});return r.json();});assert.equal(otherReminders.ok,true);assert.ok(!otherReminders.reminders.some(r=>r.data.text==='B6-RECORDATORIO-PRIVADO'));assert.equal(await page.getByText('B6-RECORDATORIO-PRIVADO · Sin fecha',{exact:true}).count(),0);
 await switchProfile('demo-santiago');await nav('Directorio');await page.getByText('SATHRI',{exact:true}).filter({visible:true}).last().click();
 await page.getByText('B6-RECORDATORIO-PRIVADO · Sin fecha',{exact:true}).waitFor();
 console.log('B6 UI PASS: issuer-specific PDF, no global fallback, private reminders isolated by profile.');
 // B7: navigate to synthetic COT-01 and assert the two canonical profits, matching one-unit value and distinct folios in actual UI.
 await page.evaluate(async()=>{
  const {newCotizacion}=await import('/src/lib/calc.js');
  const cot={...newCotizacion('GEN-DEMO-COT-01'),partidas:[{id:'P1',activo:true,cantidad:1,costoMSMS:600000,modoPrecio:'Techo presupuestal',techo:660000,marca:'Demo',modelo:'Vehículo'}],equipo:[],servicios:[],retornos:[],fianzas:[],pctIvaUtil:.5,pctIvaSat:.5,ivaSelectivo:true};
  const payload={id:'b7-ui-quote',name:'B7 COTIZACION DEMO',company:'BROKING',status:'prospecto',tipoOperacion:'Venta privada',montoEstimado:660000,folioProyecto:'BRO-DEMO-PROY-004',cotizacion:cot};
  const r=await fetch('/api/save-project',{method:'POST',body:JSON.stringify({entity:'project',payload})});const j=await r.json();if(!j.ok)throw Error(j.error);
 });
 await page.reload({waitUntil:'domcontentloaded'});await switchProfile('demo-santiago');await nav('Comercial');
 await page.getByRole('button',{name:'Cotizaciones',exact:true}).click();
 await page.getByRole('button',{name:/GEN-DEMO-COT-01/}).first().click();
 await page.getByRole('button',{name:'Finanzas',exact:true}).click();
 await page.getByText('Vista contable y fiscal (informativa)',{exact:true}).waitFor();
 assert.ok(await page.getByText('Folio proyecto: BRO-DEMO-PROY-004',{exact:true}).count()>0);
 const row7=page.getByRole('row').filter({hasText:'P1 Demo Vehículo'}).first();
 await row7.waitFor();
 const cells=await row7.getByRole('cell').allTextContents();
 assert.equal(cells.length,9);assert.equal(cells[7],cells[8]);assert.ok(cells[5].replace(/[^0-9]/g,'').startsWith('51724'));assert.ok(cells[7].replace(/[^0-9]/g,'').startsWith('55862'));
 console.log('B7 UI PASS: COT-01 profit and unit match; separate fiscal view and both folios.');
 assert.equal(errors.length,0,errors.join('; '));
 assert.equal(blocked.length,0,'unexpected network attempts: '+blocked.join(', '));
 console.log('B3 UI PASS — actual React DOM on exact candidate; simulated profiles, exclusive approval and Inbox; no remote data.');
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
