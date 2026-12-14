# LP-2027-PKG-02 — RETURN CARD DEV-005

## Estado

**LP-2027-DEV-005 COMPLETADA — ABASTECIMIENTO Y RECEPCIONES EN PREVIEW — OC Y PDF SIN CAMBIOS DE LÓGICA — SIN MIGRACIONES REMOTAS — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA**

Persistencia productiva: `LP2027_SUPPLY_PERSISTENCE=false`.

## A. Diagnóstico

### A1. DF-002 — ocho dimensiones de la OC

| Dimensión | Fuente actual verificada | Estado |
|---|---|---|
| Autorización de compra | No existe una dimensión separada. Crear/editar OC es admin; el flujo de firma no debe reinterpretarse como autorización de compra. DF-001 no aplica. | NO EXISTE COMO FUENTE PROPIA |
| Emisión | `project.ordenesCompra[]` + `estadoOperativoOC`: `borrador` / `emitida`. | EXISTE |
| Firma | Legacy: `project.firmas[]`. Nuevo flujo: Inbox `firma_documento` con `data.source='orden_compra'`; `estadoFirmaOC` / `estadoOperativoOC`. | EXISTE |
| Envío | `estadoOperativoOC='enviada_proveedor'` cuando está registrado. | EXISTE PARCIALMENTE |
| Archivo | `estadoOperativoOC='archivada_expediente'` y `estadoExpedienteOC`. | EXISTE |
| Evidencia | PDF generado por `printOrdenCompra` y documentos/archivo cuando existen. No equivale a evidencia de recepción. | PARCIAL |
| Autorización de pago | No hay fuente estructurada en la OC actual. | NO EXISTE |
| Pago ejecutado | No hay fuente estructurada en la OC actual. | NO EXISTE |

`estadoOperativoOC`, `printOrdenCompra`, firmas legacy e Inbox quedan sin cambio de lógica.

### A2. Forma real de `partidas[]`

La OC legacy conserva `id` de la fuente seleccionada. En vehículos puede corresponder a `cotizacion.partidas[].id`; en equipo/servicios puede existir `productoId` / `origen`. No todos los históricos garantizan un identificador de catálogo inequívoco.

**Regla aplicada:** solo se cruza compra ↔ necesidad con identificador exacto demostrable. Marca/modelo/texto nunca son llave. El resto se rotula `sin correspondencia confiable`.

### A3. `purchase_orders` productiva

Diagnóstico solo metadatos:
- 0 filas al diagnóstico;
- RLS habilitado;
- PK `id`;
- `project_id` nullable;
- `company_id`, `folio`, proveedor, fecha, moneda, subtotal/IVA/total;
- `partidas jsonb`, `condiciones jsonb`, `data jsonb`;
- creador/asignado y timestamps;
- UNIQUE `(user_id, folio)`;
- políticas SELECT/INSERT/UPDATE admin.

**Decisión técnica:** reutilizada y extendida por la propuesta 004. No se creó segunda tabla de OC.

### A4. Correspondencia de estados

| Categoría solicitada | Fuente |
|---|---|
| Necesidad | `getProjectSupplyState` desde cotización/needs exactas |
| Solicitud de compra | **No existe en el modelo actual — → DECISIÓN** |
| OC existente | `project.ordenesCompra[]` legacy + `purchase_orders` solo para OC sin proyecto |
| OC pendiente de autorización/firma | `borrador`, `emitida`, `en_firma` según regla existente |
| Pendiente de recepción | derivado: comprado > recibido |
| Recepción parcial | derivado: recibido > 0 y pendiente > 0 |
| Completada | derivado: pendiente = 0 |
| Incidencia | nueva capa de recepciones: sobre-recepción, intercompañía o correspondencia no confiable |

## B. Implementación

### Persistencia propuesta

- `sql/lp2027/004_supply_up.sql`
- `sql/lp2027/004_supply_down.sql`
- `sql/lp2027/test_004_supply.sql`

Incluye:
- extensión/reutilización de `purchase_orders`;
- `sociedad`, `need_ref`, referencia de origen;
- `receipts` y `receipt_lines`;
- append-only para recepción/líneas;
- idempotencia por envío;
- VIN/serie activos únicos;
- sobre-recepción permitida pero marcada incidencia;
- sociedad con CHECK;
- RLS admin-only para escrituras;
- reversión y reaplicación.

DB-CI relevante:
- #28 SUCCESS para 004 aislado;
- #29/#30 SUCCESS después de integración interna;
- #31–#37 SUCCESS acumulativos con 004+005 en las corridas válidas finales.

### Código

- `api/_lib/supply2027.js`
- `src/lib/purchase_store2027.js`
- `src/lib/receipts2027.js`
- `src/lib/supply2027.js`
- `src/views/SupplyCenter2027.js`
- `src/views/ProjectSupplyContext2027.js`
- `src/demo/fixtures_supply2027.js`

## C. Qué es real y qué es simulado

**Real / preservado**
- OC de proyecto continúan siendo autoridad en JSON legacy.
- `estadoOperativoOC`, firma, Inbox y `printOrdenCompra` se reutilizan sin cambiar sus reglas.
- `purchase_orders` existente se toma como base de OC sin proyecto.

**Simulado / Preview**
- OC sin proyecto;
- recepciones y evidencia `demo://storage`;
- correcciones/devoluciones;
- cifras nuevas Compradas/Recibidas;
- adaptadores de demostración.

**Productivo inactivo**
- migraciones 004 no aplicadas remotamente;
- adaptador productivo detrás de `LP2027_SUPPLY_PERSISTENCE=false`.

## D. Brechas

- solicitud de compra inexistente;
- autorización de compra independiente inexistente;
- autorización de pago y pago ejecutado sin fuente;
- cantidades contratadas no siempre disponibles;
- partidas legacy sin identificador exacto uniforme;
- política de sobre-recepción pendiente;
- permisos de recepción pendientes.

## E. Decisiones

Remitir al registro P02-01…P02-16 del cierre PKG-02. En particular P02-02, P02-05, P02-06, P02-07, P02-08, P02-13, P02-15 y P02-16 siguen pendientes.
