// B3: exact PR source served locally, synthetic data only, no Vercel or Supabase credentials.
// Run on existing public GitHub CI runner; Playwright is installed in a temporary directory.
import assert from 'node:assert/strict';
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
const origin='http://127.0.0.1:'+server.address().port;
let browser;
const errors=[],blocked=[];
try{
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin&&!u.pathname.startsWith('/api/'))return route.continue();
  if(['esm.sh','cdn.jsdelivr.net'].includes(u.hostname)&&u.protocol==='https:')return route.continue();
  blocked.push(u.hostname+u.pathname);return route.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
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
 assert.equal(errors.length,0,errors.join('; '));
 assert.equal(blocked.length,0,'unexpected network attempts: '+blocked.join(', '));
 console.log('B3 UI PASS — actual React DOM on exact candidate; simulated profiles, exclusive approval and Inbox; no remote data.');
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
