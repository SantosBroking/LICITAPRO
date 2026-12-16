# LP-2027 — PERSISTENCIA FINANCIERA / DRY-RUN

Estado: **PREPARADO / PREVIEW-ONLY / SIN ESCRITURAS REMOTAS**

## Hallazgo de arquitectura

La estructura nueva `project.finance2027` contiene datos financieros sensibles:
- venta/adjudicación;
- cobros/pagos;
- indirectos;
- inventario histórico;
- retornos;
- fianzas;
- intercompañía;
- fondeo;
- costo financiero;
- datos para capital/ROIC.

No debe institucionalizarse dentro de `projects.data` como solución productiva final.

Motivo: `projects.data` participa en los endpoints generales `get-workspace-data` y `save-project`; su sanitización actual fue diseñada para el proyecto operativo/cotización, no para este nuevo conjunto financiero. Persistir ahí ampliaría el perímetro de exposición y acoplaría finanzas estratégicas al objeto general del proyecto.

## project_financials legacy

La auditoría previa confirmó:
- 30 filas;
- 30/30 ligadas a proyectos;
- 0 huérfanas;
- contenido = salida histórica de `calcCotizacion()`.

Por tanto:

**NO convertir:**
- `ventaTotal` → cobro;
- `costoTotal*` → pago;
- `utilNeta` → utilidad real;
- `margen*` → ROIC;
- `totalRetornos` → retorno real;
- `totalFianzas` → fianza real.

Esos valores son snapshots calculados/proyectados.

## Dry-run implementado

Archivo:
`src/lib/finance_migration2027.js`

El dry-run:
1. clasifica cada fila legacy como `legacy_calcCotizacion`;
2. conserva íntegro el snapshot original;
3. detecta project_id huérfano;
4. detecta duplicados;
5. detecta llaves legacy desconocidas;
6. crea **0** eventos de tesorería;
7. crea **0** cobros;
8. crea **0** pagos;
9. crea **0** fondeos;
10. elimina **0** filas;
11. marca el proceso como reversible;
12. siempre regresa `safeToWrite:false`.

## Persistencia productiva recomendada

La futura persistencia estructurada debe:

- vivir fuera de `projects.data`;
- conservar `project_financials` legacy durante reconciliación;
- estar protegida server-side;
- respetar `economics_read` / `economics_write` cuando esos permisos se formalicen en el backend;
- reutilizar/consolidar una función API existente; no aumentar el conteo top-level;
- mantener snapshot histórico separado de movimientos reales;
- permitir reconciliación por `project_id`;
- no ejecutar DELETE;
- ser reversible.

## Gate productivo

Antes de cualquier escritura real:
- diseño SQL final;
- decisión de storage exacta;
- backend permission model;
- dry-run contra export real de las 30 filas;
- reconciliación 30/30;
- pruebas RLS/API;
- autorización productiva separada de Santiago.

**Este documento no autoriza migración ni integración productiva.**


## Dry-run real contra Production — solo lectura

Fecha de verificación: 2026-12-16.

Consulta exclusivamente `SELECT` sobre `public.project_financials` y `public.projects`.

Resultado:
- source rows: **30**
- linked rows: **30**
- orphan rows: **0**
- duplicate project_id: **0**
- unknown legacy keys: **0**
- snapshot más antiguo: **2026-07-15 12:52:17.484+00**
- snapshot más reciente: **2026-12-07 15:47:55.197+00**

Interpretación:
- reconciliación estructural: **30/30**
- ninguna fila requiere inventar vínculo;
- ninguna fila requiere deduplicación;
- ninguna llave cae fuera del contrato legacy conocido;
- eventos de tesorería creados: **0**;
- filas borradas/modificadas: **0**.

Este resultado **no autoriza escritura**. Solo cierra el gate de inventario/reconciliación del dry-run.
