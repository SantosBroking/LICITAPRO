# P03-06 — ESPECIFICACIÓN TÉCNICA DE IMPLEMENTACIÓN FINANCIERA

Estado: **DISEÑO TÉCNICO VALIDADO POR SANTIAGO + MAU — AUTORIZADO PARA IMPLEMENTACIÓN EN PREVIEW. PRODUCTION NO AUTORIZADA.**

## 1. Principios obligatorios

- Utilidad económica y flujo de efectivo permanecen separados.
- Utilidad/margen se calculan sin IVA.
- Toda cifra transaccional relevante debe presentar **Subtotal + IVA + Total**.
- Ningún dato inexistente se representa como cero.
- Fechas/montos estimados y reales nunca se mezclan.
- Production permanece intacta hasta paquete técnico, QA y autorización separada.
- No borrar datos históricos; migraciones deberán ser reversibles/auditables.

## 2. Reconocimiento económico

### Ingreso real
Se reconoce al **cobro real**. Contrato, entrega y factura son hitos/evidencia, no ingreso reconocido.

Datos mínimos futuros:
- amount_estimated
- amount_real
- estimated_date
- real_date
- status
- evidence_ref

### Costo real
Se reconoce desde la **Orden de Compra** según decisión de negocio.
Debe diferenciarse de:
- recepción física;
- factura proveedor;
- pago real.

## 3. Venta contratada

Captura manual validada.

Usuarios que pueden cargar/validar según decisión actual:
- Santiago
- Mau
- Thiago
- Eduardo

La persona que carga el proyecto valida el importe capturado.

Campos mínimos:
- subtotal
- iva
- total
- captured_by
- captured_at
- validated_by
- validated_at

No inferir desde la oferta presentada.

## 4. Margen actualizado

Comparación aprobada:
**Presupuestado vs Real**.

Base económica:
**sin IVA**.

Presentación:
- venta subtotal
- IVA
- venta total
- costo subtotal
- IVA
- costo total
- utilidad sin IVA
- margen %

## 5. IVA

Regla aprobada:
- `precioUnit` de OC = **sin IVA**.
- subtotal = cantidad × precioUnit.
- IVA = subtotal × tasa aplicable.
- total = subtotal + IVA.
- usar criterio/tasa centralizada.
- eliminar criterios dispersos mediante implementación controlada.
- F08 se corrige en Preview antes de cualquier integración productiva.

## 6. Anticipos

Por ahora:
**solo proyección**.

No representan:
- tesorería real;
- activo/pasivo real;
- ingreso/costo reconocido.

## 7. Retornos

Clasificación:
**costo del proyecto**.

Desglose obligatorio:
- retorno_subtotal
- retorno_iva
- retorno_total

Costo adicional de hacer efectivo el retorno:
**4% del subtotal de la factura antes de IVA**.

Debe mostrarse por separado:
- costo_facturero = subtotal_factura × 0.04

No mezclar costo_facturero con el importe del retorno.

## 8. Fianzas

Clasificación:
**costo del proyecto**.

Reconocimiento:
**completo al contratar/emitir la fianza**.

No prorratear.

Debe conservar desglose Subtotal + IVA + Total cuando aplique.

## 9. F08 / Flujo

Autorizado para corrección en Preview:
- leer campos reales `{base, valor}`;
- eliminar uso indiscriminado de `monto`;
- sustituir `×1.16` fijo por criterio IVA centralizado;
- conservar la separación entre proyección y tesorería real.

Antes/después debe existir prueba de equivalencia para conceptos no afectados.

## 10. Costo de capital y fondeo

Solo existe costo financiero si el proyecto usa fondeo.

Fuente:
**costo real de la fuente de financiamiento utilizada**.

Datos mínimos:
- funding_source
- principal
- rate_or_cost
- start_date
- end_date / payoff_date
- financial_cost_real

No usar una tasa genérica por defecto.

## 11. Capital invertido

Capital invertido consolidado =
- pagos realizados
- menos cobros recibidos
- más inventario asignado al costo
- más otros desembolsos reales

Mostrar componentes y total por separado.

## 12. Rentabilidad sobre capital

Mostrar ambas:
1. utilidad real / capital invertido;
2. utilidad real anualizada / capital promedio invertido.

No calcular hasta contar con fechas y montos reales suficientes.

## 13. Inventario preexistente

Costo imputado al proyecto:
**costo histórico real de compra**.

No usar:
- costo de reposición;
- carga financiera automática por antigüedad.

## 14. Gastos indirectos

Asignación:
**manual por proyecto**.

Campos mínimos:
- concept
- subtotal
- iva
- total
- assigned_by
- assigned_at
- evidence/note

No reparto automático por ventas, horas o porcentaje fijo.

## 15. Intercompañía

Tratamiento:
**caso por caso, captura explícita**.

No existe precio de transferencia estándar automático.

En consolidado de grupo:
**eliminar efectos intercompañía para evitar doble conteo**.

Conservar intacto el registro individual de cada empresa.

## 16. Vista principal de Economía

Orden:
1. utilidad económica;
2. flujo de efectivo.

Siempre separados.

La UI debe distinguir:
- Presupuestado
- Contratado
- Comprometido
- Real
- Tesorería
- Capital/financiamiento

## 17. Pagos y cobros

Captura directa en LicitaPro.

Modelo mínimo:
- tipo: pago | cobro
- monto_estimado
- fecha_estimada
- monto_real
- fecha_real
- status
- counterparty
- document_ref
- captured_by
- updated_by

Un estado como “Cobrada” no equivale por sí mismo a monto real.

## 18. project_financials

Decisión:
**migrar, no reutilizar directamente como fuente maestra**.

Fase previa obligatoria:
1. inventario de estructura y contenido;
2. mapeo campo a campo;
3. clasificación: migrar / histórico / descartar del modelo nuevo;
4. dry-run;
5. reconciliación;
6. migración reversible;
7. autorización productiva separada.

No borrar datos productivos.

## 19. Permisos

Economía estratégica no se abre a empleados por defecto.

Se requieren permisos separados:
- economics_read
- economics_write

Mau deberá contar con acceso financiero diferenciado mediante permisos.

Cualquier usuario adicional debe recibir permiso explícito.

La Decisión A previa sigue vigente:
costos operativos de proveedor/origen pueden permanecer visibles al empleado bajo el baseline existente, pero no la Economía estratégica.

## 20. Modelo de datos propuesto

La implementación deberá evaluar, sin migración remota todavía, entidades equivalentes a:

- project_contract_values
- project_cash_events
- project_indirect_costs
- project_funding
- project_intercompany
- project_financial_snapshot / nueva estructura destino de project_financials

La nomenclatura final se decide tras revisar compatibilidad con esquema actual.

## 21. QA mínimo obligatorio

Antes de cualquier integración productiva:

1. ingreso no reconocido sin cobro real;
2. OC genera costo reconocido según criterio aprobado;
3. subtotal + IVA + total consistentes;
4. precioUnit OC tratado sin IVA;
5. retorno calcula 4% sobre subtotal, no total;
6. fianza entra completa al contratar;
7. F08 ya no usa campo inexistente `monto`;
8. F08 no aplica `×1.16` fijo fuera del criterio central;
9. anticipos siguen solo como proyección;
10. fondeo sin tasa/costo real => costo financiero No disponible;
11. capital invertido conserva desglose;
12. ROIC no se calcula con datos incompletos;
13. inventario preexistente usa costo histórico;
14. indirectos solo manuales;
15. intercompañía individual se conserva y consolidado se elimina;
16. fechas estimadas no se confunden con reales;
17. empleado sin permiso no recibe Economía estratégica;
18. Mau con economics_read puede leer sin escribir la captura financiera (QA-D5a). *Nota QA-04A:* con Mau como `admin`, esto no es frontera de seguridad; la autoridad sobre permisos financieros queda en QA-D5b;
19. migración project_financials pasa dry-run y reconciliación;
20. Production, main y persistencia productiva intactos durante Preview.

## 22. Gate de implementación

**NO IMPLEMENTAR EN PRODUCTION** hasta:
- validación de Mau de los criterios financieros relevantes;
- diseño SQL/API/UI revisado;
- pruebas Preview en verde;
- reconciliación de project_financials;
- autorización expresa de integración productiva.

Estado:
**VALIDACIÓN DE MAU CERRADA — LISTO PARA IMPLEMENTACIÓN EN PREVIEW.**
