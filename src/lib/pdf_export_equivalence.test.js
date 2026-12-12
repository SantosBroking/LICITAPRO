import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const BASE='865bff0168683931beef5bbd635e4c7ab97faf16';

function baselineBuilder(src){
  const start=src.indexOf('export async function printCotizacionCliente(');
  const end=src.indexOf('\n// ══════════════════════════════════════════════════════════════\n// 2. RESUMEN RETORNOS',start);
  assert.ok(start>=0&&end>start,'no se encontró printCotizacionCliente en baseline');
  let seg=src.slice(start,end).trim();
  seg=seg.replace('export async function printCotizacionCliente','export async function buildCotizacionClienteHTML');
  const tail='\n  openPrint(html, nombreArchivo);\n}';
  assert.ok(seg.endsWith(tail.trimStart()),'baseline no termina en openPrint esperado');
  seg=seg.slice(0,-tail.trimStart().length)+'  return { html, nombreArchivo };\n}';
  return seg;
}

function currentBuilder(src){
  const start=src.indexOf('export async function buildCotizacionClienteHTML(');
  const end=src.indexOf('\nexport async function printCotizacionCliente(args)',start);
  assert.ok(start>=0&&end>start,'no se encontró builder extraído');
  return src.slice(start,end).trim();
}

test('DEV-003B extracción PDF conserva byte por byte la construcción del HTML de DEV-003A',()=>{
  const baseline=execFileSync('git',['show',BASE+':src/lib/pdf_export.js'],{encoding:'utf8'});
  const current=fs.readFileSync(new URL('./pdf_export.js',import.meta.url),'utf8');
  assert.equal(currentBuilder(current),baselineBuilder(baseline));
  assert.match(current,/export async function printCotizacionCliente\(args\)[\s\S]*buildCotizacionClienteHTML\(args\)[\s\S]*openPrint\(built\.html, built\.nombreArchivo\)/);
});
