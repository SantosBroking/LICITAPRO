// Standalone, owner-only preview. No API handlers, environment credentials or remote CDN.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
const operations=process.argv[3]?await (await import('./operations-lab.mjs')).lab(process.argv[3],process.argv[4]?'lp_m2_test':'lp_m2'):null;
const deps=resolve(process.argv[2]||'node_modules');
const require=createRequire(deps+'/placeholder.cjs');
const {buildSync}=require('esbuild');
const files=new Map();
const workspace=readFileSync('src/lib/supabase.js','utf8').match(/export const WORKSPACE_ID = '([^']+)';/)?.[1];
if(!workspace)throw Error('Revisar el aislamiento del identificador del espacio');
for(const name of ['xlsx/dist/xlsx.full.min.js','pdfjs-dist/build/pdf.min.js','pdfjs-dist/build/pdf.worker.min.js','jszip/dist/jszip.min.js']){
  files.set('/local/'+name.split('/').pop(),readFileSync(resolve(deps,name)));
}
files.set('/local/react.js',buildSync({stdin:{contents:"export {default,createElement,useState,useEffect,useMemo,useRef,useCallback,memo,Fragment} from 'react';export {createRoot} from 'react-dom/client'",resolveDir:deps},format:'esm',bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].contents);

files.set('/local/offline.js',"export function createClient(){throw Error('Cliente deshabilitado')}");
const html=()=>readFileSync('index.html','utf8')
 .replace('</head>',(operations?'<meta name="lp-execution" content="isolated">':'')+'</head>')
 .replace(/https:\/\/esm.sh\/[^"]+/g,url=>'/local/'+(url.includes('supabase')?'offline':'react')+'.js')
 .replace(/https:\/\/cdn.jsdelivr.net\/npm\/[^"']+\//g,'/local/');
const types={js:'text/javascript',css:'text/css',html:'text/html',png:'image/png',json:'application/json'};
createServer((req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; form-action 'none'; base-uri 'none'");
 res.setHeader('Cache-Control','no-store');
 const path=new URL(req.url,'http://localhost').pathname;
 if(operations&&['/execution','/execution/session'].includes(path))return operations(req,res,path);
 if(path==='/favicon.ico')return res.writeHead(204).end();
 if(path.startsWith('/api/'))return res.writeHead(503).end();
 if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end();
 try{
  let data=files.get(path);
  if(path==='/'||path==='/index.html')data=html();
  if(/^\/(src\/(?:[\w-]+\/)*[\w-]+\.(js|css)|manifest\.json|icon-(192|512)\.png)$/.test(path)){
    if(path.endsWith('.test.js'))throw Error();
    data=path.startsWith('/icon-')?readFileSync('.'+path):readFileSync('.'+path,'utf8').replaceAll(workspace,'demo-workspace-lp2027');
    if(path==='/src/lib/supabase.js')data=data.toString().replace(/^const (SUPA_URL|SUPA_KEY|WORKSPACE_ID) = .*$/gm,"const $1 = 'offline';");
    if(path==='/src/lib/runtime.js')data="export const IS_DEMO=true,IS_PRODUCTION=false,IS_PREVIEW_EXISTING=false,RUNTIME='demo',DEMO_CANONICAL_HOST='',resolveRuntime=()=>RUNTIME,canonicalDemoRedirectUrl=()=>null;";
  }
  if(!data)throw Error();
  res.writeHead(200,{'Content-Type':types[path.split('.').pop()]||'text/html;charset=utf-8'}).end(data);
 }catch{res.writeHead(404).end();}
}).listen(Number(process.argv[4]||3000),process.argv[4]?'127.0.0.1':'0.0.0.0');
