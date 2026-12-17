# LP-2027-PKG-03 — RETURN CARD DEV-008

## Estado

**LP-2027-DEV-008 COMPLETADA EN PREVIEW — 21/21 DECISIONES P03-06 VALIDADAS POR SANTIAGO + MAU — P03-07 F08/IVA IMPLEMENTADO EN PREVIEW — FINANZAS ESTRATÉGICAS RESTRINGIDAS — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA**

## A. Diagnóstico financiero — 18 fuentes

| Concepto | Fuente / dónde vive | Disponibilidad | Confiabilidad | Granularidad | Permisos actuales | Defecto / límite |
|---|---|---|---|---|---|---|
| Cotizaciones congeladas | `quote_versions2027.snapshot.calc` | Preview | Alta | proyecto/versión | admin | solo Preview |
| Importe contratado | no existe; oferta presentada/autorizada es referencia | No existe | — | proyecto | — | P02-13 / P03-06 |
| Costos presupuestados | `calcCotizacion` / `snapshot.calc` | Existe | Alta | proyecto/concepto | admin estratégico | DF-004 protege fórmula |
| OC / costos comprometidos | `ordenesCompra[].partidas cantidad × precioUnit` | Existe | Media | OC/línea | admin | base IVA de precioUnit no verificada |
| Recepciones / inventario | PKG-02 | Preview | Media | recepción/vehículo | reglas PKG-02 | persistencia OFF |
| Facturas proveedor | `facturaAgencia` / `facturaEquipo` | Existe | Media | vehículo | permisos existentes de costo proveedor | datos estructurados incluyen folio/total donde captura los obtuvo |
| Facturas cliente | `facturaGobierno` | Existe | Media | vehículo | admin estratégico | folio/total estructurados donde existen |
| Pagos | no existe registro real | No existe | — | — | — | Flujo proyecta, no registra pago |
| Cobros | `statusEntrega='Cobrada'` / `status='cobrado'` | Parcial | Baja | vehículo/proyecto | operativo según fuente | sin monto/fecha canónica |
| Anticipos | `Flujo.js` | Proyección | Baja | proyecto | admin | no tesorería |
| Fianzas / retornos | `cotizacion.fianzas/retornos` | Existe | Media | proyecto/partida | admin estratégico | F08 |
| Financiamiento | no existe | No existe | — | — | — | — |
| Impuestos | IVA definido/usado en varios lugares | Parcial | Media | variable | variable | criterio no uniforme |
| Gastos | no existe estructura | No existe | — | — | — | — |
| Flujo de efectivo | `Flujo.js` | Proyección | Baja | proyecto/fecha | admin | no tesorería; F08 |
| `montoEstimado` | `project.montoEstimado` | Existe | Baja | proyecto | visibilidad existente | manual |
| `project_financials` | public.project_financials | Existe | Baja | proyecto | RLS admin-only | 30 filas; cliente escribe copia de calc; no hay lector funcional |
| dashboard_metrics | DEV-002 | Existe | Media | agregado | según lente | no sustituye economía de proyecto |

### `project_financials`

Metadatos productivos, solo lectura:
- PK: `project_id text`, FK a projects.id.
- `data jsonb`.
- `updated_at timestamptz`.
- RLS habilitado.
- 30 filas al diagnóstico.
- El código actual escribe la salida de `calcCotizacion` desde `maybeSaveFinancials`; no se encontró lector que la use como fuente de la nueva Economía.

No se descargó contenido de esas filas.

### F08 confirmado

`Flujo.js` originalmente leía `r.monto` / `f.monto` y multiplicaba por 1.16, mientras retornos/fianzas se manejan como `{base, valor}`. Tras la validación expresa de Santiago + Mau, **F08 fue corregido en Preview** para consumir los totales resueltos por `calcCotizacion` y eliminar el `monto × 1.16` fijo. Production no fue modificada.

## B. Implementación

- `src/lib/economics_contracts2027.js`
- `src/lib/financial_sources2027.js`
- `src/lib/economics2027.js`
- `src/views/Economics2027.js`
- `src/demo/fixtures_economics2027.js`
- `src/lib/economics2027.test.js`
- `src/lib/financial_rules2027.js`
- `src/lib/financial_rules2027.test.js`
- `docs/lp2027/CUESTIONARIO_FINANCIERO.md`
- `docs/lp2027/P03_06_ESPECIFICACION_TECNICA.md`
- `docs/lp2027/P03_06_VALIDACION_MAU.md`

### Cinco capas

A. Presupuestada: usa únicamente calc/snapshot existentes.  
B. Comprometida: `precioUnit` de OC se interpreta **sin IVA** y se presenta Subtotal + IVA + Total con regla centralizada.  
C. Real: el costo se reconoce desde la OC conforme a P03-06; el margen actualizado sigue No disponible hasta existir ingreso real reconocido por cobro.  
D. Tesorería: pagos/cobros reales siguen No disponible mientras no exista captura estructurada; Flujo permanece explícitamente como **proyección**, con F08 corregido en Preview.  
E. Capital/financiamiento: las reglas quedaron aprobadas, pero la persistencia/captura estructurada definitiva no forma parte del cierre original de DEV-008.

`null` nunca se transforma a 0.

### Superficie Economía

- La información financiera estratégica permanece cerrada por defecto; se incorporó soporte de permiso explícito `economics_read` / `economics_write` sin abrirla al empleado general.
- Encabezado de cifras ejecutivas con valor o “No disponible — motivo”.
- Fuente/fecha cuando existe.
- Detalle A–E.
- Rótulos actualizados tras validación: “Modelo económico validado Santiago + Mau (P03-06)” y “Utilidad económica ≠ flujo de efectivo”.
- BillingTab permanece sin modificación. `Flujo.js` solo cambió en el defecto F08 expresamente autorizado, sin tocar `calc.js`, PDFs ni `commercial_breakdown.js`.

## C. Seguridad / payload — DECISIÓN A CERRADA

Santiago decidió **A**:

- Los costos de proveedor/origen continúan siendo información operativa visible al empleado bajo el baseline existente.
- Se preserva `verCostosProveedor: !!role`.
- `precioUnitario`, `precioTotal`, `iva`, `facturaAgencia` y `facturaEquipo` pueden seguir llegando al empleado cuando ya lo permitía el baseline.
- La nueva capa Economía continúa devolviendo `null` a empleado.
- Siguen bloqueados los campos financieros estratégicos: factura de venta final/intercompañía, utilidad, margen, `project_financials` y flujo financiero.
- `permissions.js` y `data_sanitize.js` no se modifican.
- El escenario 15 comprueba esta frontera exacta.

## D. Cuestionario

Las 21 decisiones fueron entregadas en `docs/lp2027/CUESTIONARIO_FINANCIERO.md` durante el paso 3 y posteriormente quedaron **21/21 respondidas por Santiago y validadas por Mau**.

La especificación técnica derivada está en `docs/lp2027/P03_06_ESPECIFICACION_TECNICA.md`. Las reglas aprobadas se materializan solo donde existe fuente suficiente; lo que aún carece de captura estructurada real permanece `No disponible` y no se inventa.

## E. Pruebas

Escenarios 10–17 cubren cinco capas, proyecto sin OC, OC con `precioUnit` sin IVA y desglose, “cobrado” sin monto, F08 corregido/rotulado como proyección, empleado, legacy e iPhone.

Se mantienen intactos `calc.js`, `commercial_breakdown.js`, PDFs, `CotizacionOperativa`, `data_sanitize.js` y `permissions.js`. `Flujo.js` solo recibió la corrección F08 autorizada tras validación Santiago + Mau.

## F. Decisiones

**P03-06 CERRADO:** 21/21 decisiones respondidas por Santiago y validadas por Mau.  
**P03-07 CERRADO EN PREVIEW:** F08 corregido e IVA de OC unificado para el alcance aprobado.  
Production continúa sin cambios y cualquier integración productiva exige autorización separada.

## Cierre

**LP-2027-DEV-008 COMPLETADA EN PREVIEW — P03-06 VALIDADO SANTIAGO + MAU — P03-07 F08/IVA CERRADO EN PREVIEW — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA.**
