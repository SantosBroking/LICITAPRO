import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--no-proxy-server'],
})
const url = 'http://127.0.0.1:3021/'
const errors = []
async function fresh(path) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1030 }, locale: 'es-MX' })
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
  await p.goto(path)
  return p
}
let p = await fresh(url + 'nuevo#Partidas')
const btn = (name) => p.locator('dialog[open]').getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).click()
const field = (name) => p.locator('.pForm [name="' + name + '"]')
const fill = async (name, value) => {
  await field(name).focus()
  await field(name).fill(String(value))
}
const toggle = (i) =>
  p
    .locator('.pForm')
    .getByLabel('Activar P' + i, { exact: true })
    .click()
const save = async (title) => {
  const target = p.waitForResponse((r) => r.url() === url + 'lab')
  await click(title)
  const res = await target
  if (!res.ok()) throw Error(await res.text())
  await btn('Editar partidas').waitFor()
}
const layout = async (key) => {
  for (const width of [320, 390, 768, 940, 1120, 1366, 1440]) {
    await p.setViewportSize({ width, height: width === 1440 ? 1030 : 800 })
    const overflow = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.pForm,.pScroll,.pBody,.pPane,.pInner,.pGrid,.pTools,.pBottom,.pEquipment,.pSummary,.pKit,.pResults',
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.scrollWidth - e.clientWidth]),
    )
    assert.deepEqual(overflow, [], key + ' at ' + width + ' ' + JSON.stringify(overflow))
  }
  if (process.env.PARTIDAS_SHOTS) {
    await p.mouse.move(1, 1)
    await p.waitForTimeout(180)
    await p.screenshot({ path: process.env.PARTIDAS_SHOTS + '/' + key + '.png' })
  }
}
try {
  await fill('title', 'Patrullas de proximidad')
  await fill('customer', 'Municipio de Valle Norte')
  await click('Datos comerciales')
  await fill('agency', 'Agencia Centro')
  await fill('recipient', 'Valle Norte')
  await fill('seller', 'Equipo comercial')
  await fill('email', 'ejemplo@example.com')
  await click('Datos comerciales')
  await click('Ver catálogo')
  await p.locator('.finder input').fill('Ranger')
  await p.locator('.pModels button').first().click()
  assert.equal(await field('list-0').count(), 0)
  assert.equal(await field('mode-0').count(), 0)
  await fill('color-0', 'Blanco')
  await fill('qty-0', 3)
  await fill('cost-0', '$580,000')
  await fill('price-0', 638000)
  await click('Equipo')
  await click('Agregar equipo')
  await fill('item-0', 'Radio móvil')
  await fill('count-0', 2)
  await fill('itemcost-0', 5800)
  await p.locator('.pBottom').getByText('$1,914,000', { exact: false }).waitFor()
  await layout('equipo')
  await click('Duplicar partida')
  await fill('qty-1', 2)
  await fill('color-1', 'Azul')
  await fill('price-1', 640000)
  await click('Equipo (1)')
  await click('Selección (1)')
  await fill('count-0', 1)
  await fill('item-0', 'Barra de luces')
  await toggle(2)
  assert.match(await p.locator('.pBottom').innerText(), /1,914,000/)
  await toggle(2)
  await click('Añadir partida')
  await fill('model-2', 'Alternativa')
  await toggle(3)
  await p.locator('.pBottom').getByText('$3,194,000', { exact: false }).waitFor()
  await layout('partidas')
  await click('Resumen')
  await p.locator('.pSummary').getByText('$3,194,000', { exact: true }).waitFor()
  await layout('resumen')
  await save('Crear operación')
  const link = p.url()
  await p.close()
  p = await fresh(link)
  await click('Editar partidas')
  await click('Datos comerciales')
  assert.equal(await field('agency').inputValue(), 'Agencia Centro')
  await click('Datos comerciales')
  await toggle(3)
  assert.equal(await field('model-2').inputValue(), 'Alternativa')
  await toggle(3)
  await click('Equipo (1)')
  await click('Selección (1)')
  assert.equal(await field('item-0').inputValue(), 'Radio móvil')
  assert.equal(await field('count-0').inputValue(), '2')
  await click('Vehículo')
  await p.setViewportSize({ width: 390, height: 844 })
  await fill('price-0', 650000)
  await click('Resumen')
  await p.locator('.pSummary').getByText('$3,230,000', { exact: true }).waitFor()
  await save('Guardar partidas')
  await p.reload()
  await p.locator('.drawer').getByText('$3,230,000', { exact: true }).first().waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS catálogo, equipo, duplicación, desactivación, resumen, sesión nueva y edición en móvil')
} catch (e) {
  console.error(
    e.message,
    errors,
    (
      await p
        .locator('dialog[open]')
        .first()
        .innerText({ timeout: 600 })
        .catch(() => '')
    ).slice(-550),
  )
  process.exitCode = 1
} finally {
  await browser.close()
}
