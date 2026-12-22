# LP-2027-PKG-02 — RETURN CARD DEV-006

## Estado

**LP-2027-DEV-006 COMPLETADA — INVENTARIO, RESERVAS Y MOVIMIENTOS EN PREVIEW — SIN DUPLICAR NI FUSIONAR VEHÍCULOS — SIN MIGRACIONES REMOTAS — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA**

Persistencia productiva: `LP2027_INVENTORY_PERSISTENCE=false`.

## A. Diagnóstico

### A1. Campos por vehículo

| Campo | Resultado |
|---|---|
| VIN | EXISTE |
| marca / modelo / versión / año / color | EXISTEN |
| sociedad propietaria | NO EXISTE |
| sociedad compradora | PARCIAL: inferible en contexto de proyecto/OC, no como dato del vehículo |
| proveedor | PARCIAL: existe en fuentes de compra/factura, no como campo canónico del vehículo |
| ubicación física | EXISTE PARCIAL: `ubicacion` es texto libre |
| proyecto | EXISTE: `vehicle.projectId` |
| OC relacionada | NO EXISTE como vínculo canónico |
| situación documental | PARCIAL: `statusDocs` / documentos |
| situación comercial | PARCIAL: `projectId` y nueva reserva/asignación |
| situación operativa | PARCIAL: `statusEntrega`, `ubicacion`, acta |
| historial | NO EXISTÍA; nueva capa Preview agrega libro de movimientos |
| costo | EXISTE en facturas / `precioTotal`; admin-only |

### A2. VIN duplicados productivos

Consulta agregada, sin devolver VIN:
- valores VIN repetidos: **0**
- registros contenidos en duplicados: **0**

No se fusionó ni modificó ningún vehículo.

### A3. Siete dimensiones

| Dimensión | Fuente / mezcla detectada |
|---|---|
| Abastecimiento | no existía como dimensión separada; se agrega vía DEV-005 |
| Disponibilidad comercial | `projectId` + reservas/asignaciones nuevas |
| Ubicación | `ubicacion` legacy + movimientos físicos nuevos |
| Ejecución | `En armadora` mezclaba ubicación/ejecución; se presenta separado |
| Entrega | `Entregada` o `Cobrada` => entregado; `actaEntrega` es evidencia |
| Documentación | `statusDocs` y documentos |
| Financiera | `Cobrada` mezcla cobro con entrega; se deriva por separado solo admin |

No se cambió ningún estado histórico.

### A4. Equipamiento por cantidades

No existía inventario por cantidades.

Existe `CATALOG_PRODUCTS[].id` y algunas cotizaciones/partidas preservan `productoId`/origen. Solo identificadores exactos conservados pueden usarse para control; históricos incompletos se marcan sin correspondencia confiable.

Los servicios nunca generan existencias.

### A5. Riesgo de borrado

- `deleteProject` elimina vehículos del proyecto.
- `deleteVehicle` elimina en duro.

**P02-12 permanece pendiente.** No se modificó producción ni estas funciones.

## B. Implementación

### Persistencia propuesta

- `sql/lp2027/005_inventory_up.sql`
- `sql/lp2027/005_inventory_down.sql`
- `sql/lp2027/test_005_inventory.sql`
- `sql/lp2027/test_inventory_concurrency.sh`

Incluye:
- `stock_items`;
- `inventory_movements` append-only;
- existencias derivadas;
- bloqueo de existencias negativas;
- `reservations` con reserva/asignación;
- compromiso único por unidad individualizada;
- bloqueo por cantidades;
- propiedad solo manual + evidencia;
- marca intercompañía sin transferencia automática;
- RLS: lectura autenticada / escritura admin;
- reversión, reaplicación y concurrencia.

DB-CI:
- #31 SUCCESS en primer HEAD de 005;
- #32–#37 SUCCESS en acumulaciones posteriores;
- #37 SUCCESS en HEAD final de 006, con 004+005, concurrencia, down y reaplicación.

### Código

- `api/_lib/inventory2027.js`
- `src/lib/inventory_ledger2027.js`
- `src/lib/reservations2027.js`
- `src/lib/inventory2027.js`
- `src/views/InventoryCenter2027.js`
- `src/views/VehicleCard2027.js`
- `src/views/ProjectSections2027.js`
- `src/demo/fixtures_inventory2027.js`

## C. Qué es real y qué es simulado

**Real / preservado**
- `vehicle.projectId` sigue siendo autoridad de asignación;
- vehículos legacy, `statusEntrega`, `statusDocs`, acta, facturas y `ubicacion` se muestran sin reescritura.

**Simulado / Preview**
- libro de movimientos;
- reservas;
- asignación trazada;
- artículo por cantidades;
- historial;
- propiedad con evidencia;
- operaciones intercompañía marcadas.

**Productivo inactivo**
- migración 005 no aplicada remotamente;
- adaptadores productivos detrás de `LP2027_INVENTORY_PERSISTENCE=false`.

## D. Brechas

- propiedad legacy;
- vínculo OC/recepción de origen;
- ubicación legacy no estructurada;
- separación definitiva Entrega/Cobro;
- permisos de reservas/asignaciones/recepción;
- proceso intercompañía formal;
- política de borrado P02-12.

## E. Decisiones

P02-03, P02-04, P02-09, P02-10, P02-11, P02-12, P02-14 y P02-16 permanecen pendientes.
