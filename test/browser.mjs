import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { add } from '../src/domain.js'
import { dateMX } from '../api/service.mjs'
const url = 'http://127.0.0.1:3021/',
  key = 'T-' + randomUUID().slice(0, 7).toUpperCase()
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--no-proxy-server'],
})
const errors = []
async function fresh() {
  const page = await browser.newPage({ viewport: { width: 1400, height: 930 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
  return page
}
let p = await fresh()
const drawer = () => p.locator('.drawer[open]')
const editor = () => p.locator('.editor')
const btn = (name, area = p) => area.getByRole('button', { name, exact: true }).first()
const click = async (name, area = p) => btn(name, area).click()
const tab = (name) => click(name, p.locator('.tabs'))
const show = (text) => drawer().getByText(text, { exact: false }).first().waitFor()
const today = dateMX()
async function fill(values = {}) {
  const form = editor()
  await form.waitFor()
  for (const [k, v] of Object.entries(values)) {
    const el = form.locator('[name="' + k + '"]')
    if ((await el.evaluate((e) => e.tagName)) === 'SELECT') await el.selectOption(v)
    else await el.fill(String(v))
  }
}
async function save(values = {}) {
  const form = editor()
  await fill(values)
  const sample = form.locator('.upload input[type=checkbox]')
  if (await sample.count()) await sample.check()
  const next = p.waitForResponse((r) => r.url() === url + 'lab')
  await form.locator('button[type=submit]').click()
  const res = await next
  if (!res.ok()) throw Error(await res.text())
  await form.waitFor({ state: 'detached' })
}
async function record(name, values, area = drawer()) {
  await click(name, area)
  await save(values)
  console.log('OK', name)
}
async function profile(name) {
  await click('Cambiar perfil de prueba')
  const next = p.waitForResponse(
    (r) => r.url() === url + 'lab' && r.request().postDataJSON().action === 'read',
  )
  await p.locator('.pop button').filter({ hasText: name }).click()
  await next
  await p.locator('footer').getByText(name, { exact: false }).waitFor()
}
async function widths() {
  for (const width of [1440, 1180, 1045, 900, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 880 })
    await p.waitForTimeout(65)
    const overflow = await p.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('dialog[open],.box,.sheet')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.tagName, e.className, e.scrollWidth, e.clientWidth]),
    )
    assert.deepEqual(overflow, [], String(width) + ' ' + JSON.stringify(overflow))
  }
  await p.setViewportSize({ width: 1400, height: 930 })
}
try {
  await p.goto(url)
  await btn('Nueva operación').waitFor()
  await widths()
  await p.locator('.search input').fill('Ambulancias urbanas')
  await p.locator('.card').first().click()
  await click('Probar carga del taller', drawer())
  await p.getByText('Puestos simultáneos · 6').waitFor()
  await widths()
  await record('Guardar comparación', {}, p)
  await click('Operaciones', p.locator('nav'))
  await click('Lista')
  await widths()
  await click('Tablero')
  await p.locator('.search input').fill('Pickups de supervisión')
  await p.locator('.card').first().click()
  await tab('Suministro')
  await show('95,900')
  await widths()
  await click('Cerrar', drawer())
  await p.locator('.search input').fill('')
  await click('Nueva operación')
  await fill({
    title: key,
    customer: 'Ejemplo',
    terms: 10,
    'sku-0': 'Patrulla',
    'qty-0': 2,
    'cost-0': 190000,
    'mode-0': 'direct',
    'price-0': 250000,
  })
  await click('Añadir partida', editor())
  await widths()
  await save({
    'sku-1': 'Autobús',
    'qty-1': 1,
    'cost-1': 800000,
    'mode-1': 'direct',
    'price-1': 920000,
  })
  await show('1,420,000')
  await widths()
  await record('Registrar fallo', { ref: key })
  await tab('Suministro')
  for (const [label, n, vin] of [
    ['Patrulla', 2, 'R'],
    ['Autobús', 1, 'T'],
  ]) {
    const box = drawer().locator('.box').filter({ hasText: label })
    await record('Agregar cotización', { supplier: 'Proveedor ' + vin, qty: n }, box)
    await record('Vincular orden', { ref: key + vin, reason: 'Cumple plazo' }, box)
    await record(
      'Recibir',
      { vins: Array.from({ length: n }, (_, i) => key + vin + i).join(', '), ref: key + vin },
      box,
    )
  }
  await tab('Taller y entrega')
  await record('Confirmar preparación', { reason: 'Revisión' }, drawer())
  await record('Confirmar preparación', { reason: 'Revisión' }, drawer())
  await record('Cargar PDF')
  await show('Pendiente de revisión')
  assert.equal(await drawer().getByText('Revisar', { exact: true }).count(), 0)
  const back = p.url()
  await click('Cerrar', drawer())
  await profile('Carla Ruiz')
  await p.goto(back)
  await record('Revisar', { result: 'yes', reason: 'Aceptado por segunda persona' })
  await click('Cerrar', drawer())
  await profile('Santiago Alba')
  await p.goto(back)
  await record('Registrar entrega', { ref: key + 'D' })
  await tab('Finanzas')
  await record('Registrar factura', { ref: key + 'F' })
  await record('Nueva promesa', { date: add(today, 4), reason: 'Compromiso' })
  await record('Registrar cobro', { ref: key + 'A', amount: 220000 })
  await show('1,200,000')
  await widths()
  const saved = p.url()
  await p.close()
  p = await fresh()
  await p.goto(saved)
  await show('1,200,000')
  const file = p.waitForEvent('download')
  await click('PDF', drawer())
  assert.ok((await readFile(await (await file).path())).subarray(0, 5).toString() === '%PDF-')
  await record('Registrar cobro', { ref: key + 'B' })
  await record('Registrar pago', { ref: key + 'C' })
  await record('Registrar pago', { ref: key + 'D' })
  await tab('Resumen')
  await show('Conciliada')
  await click('Cerrar', drawer())
  for (const page of ['Tesorería', 'Inventario', 'Agenda', 'Actividad']) {
    await click(page, p.locator('nav'))
    await p.locator('h1').filter({ hasText: page }).waitFor()
    await widths()
    if (page === 'Tesorería') await record('Guardar escenario', { label: key }, p)
  }
  await profile('Mateo Mora')
  await click('Operaciones', p.locator('nav'))
  assert.equal(await btn('Nueva operación').count(), 0)
  assert.equal(await btn('Tesorería').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS',
    key,
    'dos partidas · segundo perfil · conciliación · persistencia · restricciones · 7 anchos',
  )
} catch (e) {
  console.error(e.message, errors, (await p.locator('body').innerText()).slice(-750))
  process.exitCode = 1
} finally {
  await browser.close()
}
