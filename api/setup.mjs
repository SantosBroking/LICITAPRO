import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { pathToFileURL } from 'node:url'
import { run, dateMX } from './service.mjs'
import { local, pool } from './local.mjs'
import { add } from '../src/domain.js'
export const members = [
  ['sa', 'Santiago Alba', 'director'],
  ['lv', 'Laura Vega', 'buyer'],
  ['mm', 'Mateo Mora', 'workshop'],
  ['cr', 'Carla Ruiz', 'treasury'],
  ['ni', 'Nora Ibarra', 'viewer'],
]
export async function testPDF(action = 'Evidencia') {
  const file = await PDFDocument.create(),
    page = file.addPage([510, 340]),
    font = await file.embedFont(StandardFonts.HelveticaBold)
  page.drawText('LICITAPRO    /    DESARROLLO', {
    x: 34,
    y: 280,
    font,
    size: 14,
    color: rgb(0.24, 0.3, 0.92),
  })
  page.drawText('Documento de prueba', { x: 34, y: 185, font, size: 30 })
  page.drawText(action + '  /  ' + dateMX(), { x: 34, y: 140, size: 16 })
  page.drawText('Simulación. Sin firma, sin validez comercial, fiscal ni jurídica.', {
    x: 34,
    y: 40,
    size: 12,
  })
  return Buffer.from(await file.save()).toString('base64')
}
export async function setup(db = 'fleet_lab') {
  local(true)
  const root = pool('postgres', 'postgres')
  try {
    if (!(await root.query("select 1 from pg_roles where rolname='fleet_app'")).rowCount)
      await root.query('create role fleet_app login nosuperuser nobypassrls')
    if (!(await root.query('select 1 from pg_database where datname=$1', [db])).rowCount)
      await root.query('create database ' + db)
  } finally {
    await root.end()
  }
  const admin = pool('postgres', db)
  try {
    for (const file of ['001', '002', '003'])
      await admin.query(await readFile(new URL('../sql/' + file + '.sql', import.meta.url), 'utf8'))
    for (const org of ['BROKING', 'SATHRI']) {
      await admin.query('insert into companies(org) values($1) on conflict do nothing', [org])
      for (const m of members) {
        if ((org === 'BROKING' && m[0] === 'ni') || (org === 'SATHRI' && m[0] === 'lv')) continue
        await admin.query('insert into people values($1,$2,$3,$4,true) on conflict do nothing', [org, ...m])
      }
    }
  } finally {
    await admin.end()
  }
}
export async function seed(db = 'fleet_lab') {
  const p = pool('fleet_app', db),
    pdf = await testPDF()
  const date = (d) => add(dateMX(), d)
  try {
    for (const org of ['BROKING', 'SATHRI']) {
      let state = await run(p, 'sa', { org, action: 'read' }),
        job
      if (state.rev) continue
      const prefix = org[0]
      const act = async (action, x, actor = 'sa') => {
        const id = randomUUID()
        if (action === 'create') job = id
        state = await run(p, actor, { org, action, x, job, id, pdf, rev: state.rev })
      }
      const current = () => state.jobs.find((j) => j.id === job),
        line = () => current().lines[0]
      const stocks = [
        ['pickup', 2],
        ['rescue', 1],
        ['suv', 2],
        ['sedan', 2],
        ['cargo', 1],
      ]
      for (const [sku, n] of stocks)
        await act('stock', {
          sku,
          location: 'Patio Norte',
          ref: 'INV-' + sku,
          vins: Array.from({ length: n }, (_, i) => prefix + '-DEMO-' + sku.toUpperCase() + '-0' + i).join(
            ',',
          ),
        })
      const demo =
        org === 'BROKING'
          ? [
              ['Flotilla de inspección', 'Distrito La Palma', 'suv', 5, 520000, 410000, 21, 0, 'lv'],
              ['Reparto de última milla', 'Logística Alba', 'service', 7, 608000, 491000, 11, 1, 'lv'],
              ['Autobuses escolares', 'Colegio Valle Real', 'bus', 2, 1680000, 1390000, 12, 2, 'mm'],
              ['Vehículos administrativos', 'Grupo Terral', 'sedan', 4, 348000, 273000, 6, 3, 'cr'],
              ['Camiones de carga', 'Transportes Litoral', 'cargo', 3, 885000, 725000, 8, 1, 'sa'],
              ['Unidades de campo', 'Agro Sierra', 'suv', 8, 580000, 470000, 3, 0, 'sa'],
              ['Transporte de personal', 'Parque Industrial Norte', 'van', 4, 935000, 773000, 1, 2, 'mm'],
              ['Patrullas municipales', 'Municipio de Altavista', 'patrol', 6, 780000, 642000, 3, 3, 'cr'],
              ['Pickups de supervisión', 'Constructora Horizonte', 'pickup', 8, 645000, 527000, 10, 1, 'lv'],
              ['Ambulancias urbanas', 'Hospital Santa Elena', 'rescue', 5, 1340000, 1120000, 14, 0, 'sa'],
            ]
          : [
              ['Traslados interurbanos', 'Colegio Central', 'van', 4, 910000, 732000, 10, 1, 'sa'],
              ['Inspección de rutas', 'Grupo Valle', 'pickup', 6, 640000, 528000, 9, 0, 'mm'],
            ]
      let n = 0
      for (const [title, customer, sku, qty, price, cost, d, stage, owner] of demo) {
        n++
        const ref = prefix + '-LAB-' + n
        const spec = { sku, qty, price, cost, prep: stage > 1 ? 1 : 3 }
        await act('create', {
          title,
          customer,
          owner,
          due: date(d),
          terms: 15,
          lines: n === 1 && org === 'BROKING' ? [spec, { ...spec, sku: 'pickup', qty: 3 }] : [spec],
        })
        const lid = line().id
        const bid = (supplier, count, factor, freight, days) =>
          act('quote', {
            line: lid,
            supplier,
            qty: count,
            cost: Math.round(cost * factor),
            freight,
            arrival: date(days),
            valid: date(5),
          })
        if (stage > 0) await act('award', { ref: 'FALLO-' + ref })
        if (stage > 1) {
          if (line().free)
            await act('hold', {
              line: lid,
              units: line()
                .available.slice(0, line().free)
                .map((v) => v.id),
            })
          await bid('Agencia del Centro', qty, 1, 0, 0)
          await act('buy', {
            line: lid,
            quote: line().quotes[0].id,
            qty: line().need,
            ref: 'OC-' + ref,
            reason: 'Entrega inmediata',
            due: date(6),
          })
          const vins = Array.from({ length: line().inbound }, (_, i) => ref + '-00' + i)
          await act(
            'receive',
            {
              line: lid,
              order: line().orders[0].id,
              vins: vins.join(' '),
              location: 'Taller A',
              ref: 'REC-' + ref,
            },
            'mm',
          )
          await act(
            'prepare',
            {
              line: lid,
              units: line()
                .units.slice(0, stage === 3 ? qty : qty - 1)
                .map((v) => v.id),
              reason: 'Inspección mecánica y de equipamiento',
            },
            'mm',
          )
          await act('submit', { label: 'Certificados del lote', expires: date(45) }, 'mm')
          if (stage === 3) {
            await act('review', { doc: current().docs[0].id, result: 'yes', reason: 'Expediente verificado' })
            await act('deliver', { units: line().units.map((u) => u.id), ref: 'ACT-' + ref }, 'mm')
            const delivery = current().deliveries[0].id
            await act('invoice', { delivery, ref: 'FA-' + ref }, 'cr')
            await act(
              'promise',
              { delivery, date: date(sku === 'patrol' ? 0 : 4), reason: 'Confirmación de pago' },
              'cr',
            )
            await act(
              'settle',
              { target: delivery, amount: Math.round(price * qty * 0.35), ref: 'AB-' + ref },
              'cr',
            )
          }
        } else {
          await bid('Movilidad Central', qty, 0.99, 22000, 2)
          await bid('Distribuidora Lago', Math.max(1, Math.floor(qty / 2)), 0.94, 9500, 3)
          await bid('Unidades del Sur', qty, 0.87, 5100, 18)
          if (stage === 1 && sku !== 'pickup') {
            if (line().free)
              await act('hold', {
                line: lid,
                units: line()
                  .available.slice(0, line().free)
                  .map((v) => v.id),
              })
            await act('buy', {
              line: lid,
              quote: line().quotes.find((q) => q.supplier === 'Movilidad Central').id,
              qty: line().need,
              ref: 'OC-' + ref,
              reason: 'Garantía local',
              due: date(13),
            })
          }
        }
      }
      console.log(org, state.jobs.length, 'operaciones, revisión', state.rev)
    }
  } finally {
    await p.end()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await setup()
  await seed()
}
