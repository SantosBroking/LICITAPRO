import{cp,mkdir,rm,writeFile}from'node:fs/promises';
const out=new URL('../dist/',import.meta.url);
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
for(const f of['index.html','manifest.json','icon-192.png','icon-512.png']) await cp(new URL('../'+f,import.meta.url),new URL(f,out));
await cp(new URL('../src/',import.meta.url),new URL('src/',out),{recursive:true,filter:(src)=>!src.endsWith('.test.js')&&!src.endsWith('.test.mjs')});
const headers='/\n  Cache-Control: no-cache, no-store, must-revalidate\n/index.html\n  Cache-Control: no-cache, no-store, must-revalidate\n/src/*\n  Cache-Control: no-cache, no-store, must-revalidate\n';
await writeFile(new URL('_headers',out),headers);
console.log('Cloudflare static build listo en dist/');
