import { chromium } from 'playwright-core'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--no-proxy-server'],
})
const p = await b.newPage({ viewport: { width: 1366, height: 830 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(5000)
const key = 'EQ-' + randomUUID().slice(0, 6).toUpperCase()
const click = (name, area = p) => area.getByRole('button', { name, exact: true }).first().click()
const fill = async (name, value) => {
  const el = p.locator('.editor [name="' + name + '"]')
  await el.focus()
  await el.fill(String(value))
}
const save = async (label) => {
  const next = p.waitForResponse((r) => r.url().endsWith('/lab'))
  await click(label, p.locator('.editor'))
  const res = await next
  if (!res.ok()) throw Error(await res.text())
  await p.locator('.editor').waitFor({ state: 'detached' })
}
const search = (text) => p.getByPlaceholder('Buscar equipo o clave').fill(text)
const widths = async () => {
  for (const width of [320, 390, 760, 1024, 1440]) {
    await p.setViewportSize({ width, height: 830 })
    const overflow = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.eqCatalog,.eqFilters,.eqList,.eqRow,.pPane,.pScroll,.pEquipment,.eqFooter,.eqBatch,.pTools',
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.className),
    )
    assert.deepEqual(overflow, [], width + 'px ' + overflow.join(','))
  }
}
try {
  await p.goto('http://127.0.0.1:3021/nuevo#Inventario')
  await click('Equipo')
  await click('Nuevo artículo')
  for (const [k, v] of Object.entries({
    code: key,
    category: 'Prueba',
    name: 'Barra ' + key,
    cost: 1200,
    qty: 9,
  }))
    await fill(k, v)
  await save('Confirmar registro')
  await search(key)
  await click('Movimiento de Barra ' + key)
  await p.locator('[name=direction]').selectOption('out')
  await fill('qty', 2)
  await fill('reason', 'Salida de prueba')
  await save('Confirmar registro')
  await p.getByText('7 en stock', { exact: true }).waitFor()
  await widths()
  await click('Operaciones', p.locator('nav'))
  await click('Nueva operación')
  await fill('title', key)
  await fill('customer', 'Cliente de prueba')
  await fill('qty-0', 3)
  await fill('price-0', 150000)
  await fill('cost-0', 120000)
  await click('Equipo')
  await search(key)
  await click('Agregar Barra ' + key)
  await click('Sumar Barra ' + key)
  await search('radio movil')
  await click('Agregar Radio móvil')
  await search('')
  await p.getByLabel('Categoría de equipo').selectOption('GPS')
  await p.getByLabel('Solo en existencia').check()
  await click('Agregar 2 artículos más')
  await p.locator('.eqFooter').getByText('15 piezas').waitFor()
  await widths()
  await click('Duplicar partida')
  await fill('qty-1', 1)
  await click('Equipo (4)')
  await search(key)
  await p.getByText('Falta 1', { exact: true }).waitFor()
  await click('Resumen', p.locator('.pTabs'))
  await p
    .locator('.eqShort')
    .getByText('Barra ' + key + ' · 1 por conseguir')
    .waitFor()
  await save('Crear operación')
  await p.reload()
  await click('Editar partidas')
  await click('Equipo (4)')
  await search(key)
  await p.getByText('7 en stock', { exact: true }).waitFor()
  await p.getByText('Falta 1', { exact: true }).waitFor()
  await click('Restar Barra ' + key)
  await p.getByText('5 requeridas', { exact: true }).waitFor()
  await click('Selección (4)')
  assert.equal(await p.locator('[name=item-0]').inputValue(), 'Barra ' + key)
  await save('Guardar partidas')
  assert.deepEqual(errors, [])
  console.log('PASS inventario, catálogo, selección múltiple, duplicación, faltantes y persistencia')
} finally {
  await b.close()
}
