// Stable opening balances for the private laboratory. Quantities and MXN costs are fictitious.
// null = a service or a concept with no physical stock.
const opening = [
  ['01-001', 'Imagen', 'Rotulación institucional', 8200, null],
  ['01-002', 'Imagen', 'Pintura institucional', 14000, null],
  ['01-003', 'Imagen', 'Calcas / vinil', 5200, 19],
  ['01-004', 'Imagen', 'Números económicos', 450, 35],
  ['01-005', 'Imagen', 'Kit Imagen institucional completa', 17500, 4],
  ['02-006', 'Fierros', 'Roll bar', 8100, 8],
  ['02-007', 'Fierros', 'Burrera central metálica', 5500, 5],
  ['02-008', 'Fierros', 'Burrera central metálica sedan', 4800, 12],
  ['02-009', 'Fierros', 'Burrera central metálica van', 7200, 0],
  ['02-010', 'Fierros', 'Burrera central silicón', 4300, 8],
  ['02-011', 'Fierros', 'Defensa trasera antiderrapante', 6900, 6],
  ['02-012', 'Fierros', 'Protector de ventana tipo rejilla', 2450, 14],
  ['02-013', 'Fierros', 'Mampara Divisora', 6700, 5],
  ['02-014', 'Fierros', 'Banca central metálica', 3150, 0],
  ['02-015', 'Fierros', 'Soporte para radio', 890, 23],
  ['02-016', 'Fierros', 'Lona con ventanas laterales', 2850, 3],
  ['02-017', 'Fierros', 'Adaptación especial', 1150, null],
  ['02-K1', 'Fierros', 'Kit fierros Pickup Full', 31500, 1],
  ['02-K2', 'Fierros', 'Kit fierros Pickup Leve', 18500, 3],
  ['02-K3', 'Fierros', 'Kit fierros SUV Full', 26500, 0],
  ['02-K4', 'Fierros', 'Kit fierros SUV Leve', 14300, 6],
  ['03-018', 'Luces / Sirenas', 'Torreta LED roja y azul grande', 18900, 9],
  ['03-019', 'Luces / Sirenas', 'Torreta LED roja y azul chica', 11500, 6],
  ['03-020', 'Luces / Sirenas', 'Luz interior', 1250, 14],
  ['03-021', 'Luces / Sirenas', 'Módulo LED flexible', 750, 42],
  ['03-022', 'Luces / Sirenas', 'Luces laterales LED', 1520, 18],
  ['03-023', 'Luces / Sirenas', 'Luces estroboscópicas Torreta', 2410, 21],
  ['03-024', 'Luces / Sirenas', 'Luces LED Viseras', 1620, 0],
  ['03-025', 'Luces / Sirenas', 'Luz LED circular', 490, 4],
  ['03-026', 'Luces / Sirenas', 'Sirena policial con bocina', 7800, 8],
  ['03-028', 'Luces / Sirenas', 'Controlador electrónico de luces y sirena', 4200, 10],
  ['03-029', 'Luces / Sirenas', 'Mando para bocina', 1250, 13],
  ['03-030', 'Luces / Sirenas', 'Adaptación especial luces', 1500, null],
  ['03-K1', 'Luces / Sirenas', 'Kit Sistema integral Patrulla Full', 31200, 6],
  ['03-K2', 'Luces / Sirenas', 'Kit Sistema integral Patrulla Leve', 22400, 3],
  ['04-028', 'Video', 'Sistema videovigilancia Full', 48700, 6],
  ['04-029', 'Video', 'Sistema videovigilancia Leve', 27500, 1],
  ['04-030', 'Video', 'Grabador MNVR', 15800, 3],
  ['04-031', 'Video', 'Cámara ANPR / lectura de placas', 12650, 2],
  ['04-032', 'Video', 'Cámara domo', 4250, 12],
  ['04-033', 'Video', 'Monitor táctil vehicular', 6800, 0],
  ['04-034', 'Video', 'Cableado e integración', 2800, null],
  ['04-035', 'Video', 'Adaptaciones especiales video', 1100, null],
  ['05-034', 'Radio', 'Radio móvil', 5800, 15],
  ['05-035', 'Radio', 'Radio portátil', 3800, 4],
  ['05-036', 'Radio', 'Antena para radio', 720, 28],
  ['05-037', 'Radio', 'Programación de radio', 350, null],
  ['05-038', 'Radio', 'Accesorios de radio', 450, 19],
  ['05-K1', 'Radio', 'Kit Radio Hytera TETRA', 15400, 0],
  ['06-039', 'GPS', 'GPS vehicular', 2200, 25],
  ['06-040', 'GPS', 'Antena GPS', 650, 8],
  ['06-041', 'GPS', 'Plataforma de rastreo', 450, null],
  ['06-042', 'GPS', 'Instalación GPS', 850, null],
  ['07-043', 'Consumibles', 'Fusibles', 18, 85],
  ['07-045', 'Consumibles', 'Cableado menor', 95, 38],
  ['07-046', 'Consumibles', 'Conectores', 45, 140],
  ['07-049', 'Consumibles', 'Consumibles generales', 340, 19],
  ['07-050', 'Consumibles', 'Extras', 200, null],
  ['08-050', 'Mano de obra', 'Mano de obra general', 2500, null],
  ['08-051', 'Mano de obra', 'Instalación especial', 3900, null],
  ['08-052', 'Mano de obra', 'Integración de sistemas', 3200, null],
  ['08-053', 'Mano de obra', 'Revisión final', 850, null],
  ['08-P1', 'Mano de obra', 'Premio 1 al equipo', 600, null],
  ['08-P2', 'Mano de obra', 'Premio 2 al equipo', 600, null],
  ['09-054', 'Traslados', 'Traslado unitario', 3200, null],
  ['09-055', 'Traslados', 'Maniobras', 900, null],
  ['09-056', 'Traslados', 'Entrega local', 850, null],
  ['09-057', 'Traslados', 'Entrega foránea', 4200, null],
]

// Events are already scoped to one society and ordered newest first.
// Quoting equipment never generates a warehouse movement.
export function equipmentCatalog(events, money) {
  const products = new Map(
    opening.map(([id, category, name, cost, stock]) => [id, { id, category, name, cost, stock }]),
  )
  for (let i = events.length - 1; i >= 0; i--) {
    const { action, detail: x } = events[i]
    if (action === 'newProduct') {
      const id = x.code.trim().toUpperCase()
      products.set(id, {
        id,
        category: x.category.trim(),
        name: x.name.trim(),
        cost: Number(x.cost),
        stock: Number(x.qty),
      })
    }
    if (action === 'equipmentMove') {
      const p = products.get(x.product)
      p.stock += (x.direction === 'in' ? 1 : -1) * Number(x.qty)
    }
  }
  return Array.from(products.values(), (p) => {
    if (!money) delete p.cost
    return p
  })
}
