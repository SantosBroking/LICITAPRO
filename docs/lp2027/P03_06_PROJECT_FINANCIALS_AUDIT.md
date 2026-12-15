# P03-06 — AUDITORÍA READ-ONLY DE project_financials

Estado: **AUDITADO / SIN ESCRITURAS / SIN MIGRACIÓN REMOTA**

Fecha de auditoría: 2026-12-15  
Proyecto Supabase inspeccionado: `lzogvusabogzitwnlttb`

## Resultado

La tabla productiva `public.project_financials` contiene **30 filas**.

Integridad referencial:
- 30/30 filas ligadas a un proyecto existente.
- 0 huérfanas.

Rango temporal de snapshots:
- más antiguo: 2026-07-15
- más reciente: 2026-12-07

Estructura:
- `project_id text PK/FK -> projects.id`
- `data jsonb`
- `updated_at timestamptz`
- RLS habilitado.
- Comentario existente: datos financieros sensibles; salida íntegra de `calcCotizacion()`; admin-only.

## Naturaleza de los datos

Los campos observados son resultados derivados del motor de cotización, entre ellos:

- `ventaSIVA`
- `ventaTotal`
- `ivaVenta`
- `costoVehSIVA` / `costoVehCIVA`
- `costoEqSIVA` / `costoEqCIVA`
- `costoServSIVA` / `costoServCIVA`
- `costoRetornosSIVA`
- `costoFianzasSIVA`
- `costoInternosSIVA`
- `costoTotalSIVA` / `costoTotalCIVA`
- `ivaVeh`, `ivaEq`, `ivaServ`, `ivaRetornos`, `ivaFianzas`
- `ivaAcreditable`, `ivaAlSAT`, `ivaAUtilidad`, `ivaSobrante`
- `utilBruta`, `utilNeta`
- `margen`, `margenNeto`
- `totalRetornos`, `totalFianzas`
- `unidades`
- `ivaSelectivo`

Todos los valores observados son numéricos salvo `ivaSelectivo` (booleano).

## Conclusión de migración

**NO migrar estas 30 filas a cobros, pagos, capital, fondeo, indirectos o tesorería.**

No son eventos financieros reales; son snapshots derivados de una cotización.

Destino técnico recomendado conforme a la decisión 20B:

1. Conservar `project_financials` intacta mientras se prepara la transición.
2. Clasificar sus 30 filas como **legacy calculation snapshot**.
3. En una futura estructura nueva, mapearlas únicamente a un equivalente de:
   - `project_financial_snapshot`, o
   - snapshot de cálculo/versionado histórico.
4. No convertir `ventaTotal` en cobro real.
5. No convertir `costoTotal*` en pago real.
6. No convertir margen/utilidad histórica en rentabilidad real.
7. Reconciliar por `project_id` y fecha antes de cualquier migración productiva.
8. Mantener migración reversible y sin DELETE.

## Nueva estructura Preview

La captura estructurada nueva vive por ahora en:

`project.finance2027`

Incluye:
- `contractValue`
- `cashEvents`
- `indirectCosts`
- `funding`
- `inventoryHistoricalCost`
- `otherDisbursements`
- `intercompany`

Esta estructura está aislada en Preview y **no escribe `project_financials`**.

## Gate

Antes de migrar datos productivos se requiere:

- diseño SQL/API específico;
- dry-run;
- reconciliación 30/30;
- QA;
- autorización productiva separada de Santiago.

**PRODUCTION NO MODIFICADA.**
