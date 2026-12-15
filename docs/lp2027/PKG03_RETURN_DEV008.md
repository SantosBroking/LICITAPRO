# LP-2027-PKG-03 — RETURN CARD DEV-008

## Estado

**LP-2027-DEV-008 IMPLEMENTADA EN PREVIEW — ACEPTACIÓN BLOQUEADA POR CRITERIO DE PAYLOAD FINANCIERO DE EMPLEADO — DF-004 INTACTO — CUESTIONARIO ENTREGADO — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA**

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

`Flujo.js` lee `r.monto` / `f.monto` y multiplica por 1.16, mientras retornos/fianzas se manejan como `{base, valor}`. DEV-008 **no lo corrige**; solo lo rotula.

## B. Implementación

- `src/lib/economics_contracts2027.js`
- `src/lib/financial_sources2027.js`
- `src/lib/economics2027.js`
- `src/views/Economics2027.js`
- `src/demo/fixtures_economics2027.js`
- `src/lib/economics2027.test.js`
- `docs/lp2027/CUESTIONARIO_FINANCIERO.md`

### Cinco capas

A. Presupuestada: usa únicamente calc/snapshot existentes.  
B. Comprometida: muestra OC línea por línea; no totaliza mientras la base IVA no esté validada.  
C. Real: evidencia documental; costo real y margen actualizado quedan No disponible.  
D. Tesorería: pagos/cobros reales No disponible; Flujo solo aparece como proyección con rótulo F08.  
E. Capital/financiamiento: No disponible.

`null` nunca se transforma a 0.

### Superficie Economía

- Restringida a admin, igual que la información financiera estratégica actual.
- Encabezado de cifras ejecutivas con valor o “No disponible — motivo”.
- Fuente/fecha cuando existe.
- Detalle A–E.
- Rótulos obligatorios: “Modelo económico pendiente de validación (DF-004)” y “Proyección ≠ tesorería”.
- BillingTab y Flujo siguen alojados debajo, sin modificación.

## C. Seguridad / payload — BLOQUEO DE ACEPTACIÓN

- `getProjectEconomics2027` devuelve `null` para empleado.
- El nuevo Expediente no incorpora categorías financieras estratégicas nuevas al empleado.
- No se creó rol Finanzas ni se amplió permiso alguno.
- **Hallazgo de bloqueo:** el baseline existente define `verCostosProveedor: !!role`; por tanto un empleado conserva costos de proveedor/origen.
- `sanitizeVehicleForRole` preserva para empleado `precioUnitario`, `precioTotal`, `iva`, `facturaAgencia` y `facturaEquipo`.
- Esto contradice el criterio PKG-03 que exige que el payload del recorrido de empleado no incluya `precioUnit`/`precioTotal` ni campos financieros.
- La prueba estricta fue añadida a `fixtures_pkg03.test.js` y **CI #224 falló exactamente en Demo isolation tests**.
- No se modificaron `permissions.js` ni `data_sanitize.js` para resolverlo unilateralmente, porque hacerlo cambiaría una decisión previa explícita de visibilidad operativa.

**REQUIERE DECISIÓN DE SANTIAGO:** mantener costos de proveedor visibles para empleado y ajustar el criterio P03, o retirar esos campos del payload de empleado para cumplir literalmente DEV-008.

## D. Cuestionario

Las 21 decisiones fueron entregadas en `docs/lp2027/CUESTIONARIO_FINANCIERO.md` durante el paso 3. P03-06 permanece pendiente de Santiago y Mau.

Hasta su respuesta: venta contratada, costos reales, margen actualizado, cobros/pagos reales, capital, financiamiento y rentabilidad permanecen No disponible.

## E. Pruebas

Escenarios 10–17 cubren cinco capas, proyecto sin OC, base IVA no verificada, “cobrado” sin monto, F08 rotulado, empleado, legacy e iPhone.

No se modificaron `calc.js`, `commercial_breakdown.js`, `Flujo.js`, PDFs, `CotizacionOperativa`, `data_sanitize.js` ni `permissions.js`.

## F. Decisiones

P03-06 y P03-07 permanecen pendientes. No se introdujo fórmula contable ni criterio de reconocimiento.

## Cierre

**LP-2027-DEV-008 — IMPLEMENTACIÓN PREVIEW COMPLETA; ACEPTACIÓN PENDIENTE POR BLOQUEO DE PAYLOAD DE EMPLEADO. INTEGRACIÓN PRODUCTIVA NO AUTORIZADA.**
