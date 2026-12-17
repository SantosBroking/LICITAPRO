import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function currentBuilder(src){
  const start=src.indexOf('export async function buildCotizacionClienteHTML(');
  const end=src.indexOf('\nexport async function printCotizacionCliente(args)',start);
  assert.ok(start>=0&&end>start,'no se encontró builder extraído');
  return src.slice(start,end).trim();
}

test('PDF cliente conserva un solo bloque global Subtotal IVA Total tras ajuste aprobado',()=>{
  const src=fs.readFileSync(new URL('./pdf_export.js',import.meta.url),'utf8');
  const builder=currentBuilder(src);
  const totals=(builder.match(/TOTAL c\/IVA:/g)||[]).length;
  assert.equal(totals,1,'el PDF cliente debe mostrar TOTAL c/IVA una sola vez');
  assert.match(builder,/Subtotal s\/IVA:/);
  assert.match(builder,/IVA \(16%\):/);
  assert.doesNotMatch(builder,/<tfoot>[\s\S]*TOTAL c\/IVA:/);
});

test('PDF cliente usa datos de destino de emisión con fallback legacy',()=>{
  const src=fs.readFileSync(new URL('./pdf_export.js',import.meta.url),'utf8');
  const builder=currentBuilder(src);
  assert.match(builder,/cot\.dependenciaCotizacion\|\|project\.dependencia/);
  assert.match(builder,/cot\.nivelGobiernoCotizacion\|\|project\.nivelGobierno/);
  assert.match(builder,/cot\.municipio\|\|project\.municipio/);
});

test('wrapper de impresión sigue usando builder y openPrint',()=>{
  const src=fs.readFileSync(new URL('./pdf_export.js',import.meta.url),'utf8');
  assert.match(src,/export async function printCotizacionCliente\(args\)[\s\S]*buildCotizacionClienteHTML\(args\)[\s\S]*openPrint\(built\.html, built\.nombreArchivo\)/);
});

test('preflight compartido conserva destino biblioteca y condiciones',()=>{
  const src=fs.readFileSync(new URL('../views/QuoteEmissionPreflight2027.js',import.meta.url),'utf8');
  assert.match(src,/Antes de generar la cotización/);
  assert.match(src,/dependenciaCotizacion/);
  assert.match(src,/condicionesGuardadas/);
  assert.match(src,/condicionesLista/);
  assert.match(src,/Generar cotización/);
});

test('cotización independiente abre preflight antes del PDF',()=>{
  const src=fs.readFileSync(new URL('../views/QuoteWorkspace2027.js',import.meta.url),'utf8');
  assert.match(src,/QuoteEmissionPreflight2027/);
  assert.match(src,/setEmissionOpen\(true\)/);
  assert.match(src,/confirmEmission/);
});

test('proyecto existente abre el mismo preflight y no imprime directo desde el botón cliente',()=>{
  const src=fs.readFileSync(new URL('../views/Projects.js',import.meta.url),'utf8');
  assert.match(src,/QuoteEmissionPreflight2027/);
  assert.match(src,/setShowQuoteEmission\(true\)/);
  assert.match(src,/confirmQuoteEmission/);
  assert.match(src,/📄 Cotización cliente/);
  assert.doesNotMatch(src,/onClick:async \(\)=>\{ const c=cotRef\.current; const cc=calcCotizacion\(c\); await printCotizacionCliente/);
});


test('proyecto existente expone versionado congelado sin alterar PDF previo',()=>{
  const src=fs.readFileSync(new URL('../views/Projects.js',import.meta.url),'utf8');
  assert.match(src,/Versiones congeladas/);
  assert.match(src,/Congelar nueva versión/);
  assert.match(src,/quoteVersions2027\.freeze/);
  assert.match(src,/buildCotizacionClienteHTML/);
  assert.match(src,/verifyFrozenVersion2027/);
  assert.match(src,/openProjectFrozenVersion/);
});
