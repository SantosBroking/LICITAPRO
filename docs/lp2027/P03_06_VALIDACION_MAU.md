# P03-06 — VALIDACIÓN DE MAU

Estado: **VALIDADO POR MAU — CRITERIOS FINANCIEROS ACEPTADOS PARA IMPLEMENTACIÓN EN PREVIEW**  
Origen: decisiones 1–21 respondidas por Santiago.  
Objetivo: confirmar criterios financieros antes de modificar fórmulas, IVA, F08 o estructuras productivas.

## Instrucción de respuesta

Para cada punto indicar únicamente:

- **VALIDO**
- **CAMBIO:** <criterio propuesto>
- **REQUIERE REVISIÓN CON SANTIAGO**

No hace falta volver a descubrir el sistema ni revisar código para esta validación.

---

## A. Reconocimiento económico

### 1. Ingreso real
**Decisión Santiago:** reconocer ingreso al **cobro real**.  
Contrato, entrega y factura son hitos/evidencia, no ingreso real.

Mau: **VALIDO**

### 2. Costo real
**Decisión Santiago:** reconocer costo desde la **Orden de Compra**.  
Recepción, factura proveedor y pago permanecen como eventos separados.

Mau: **VALIDO**

### 3. Venta contratada
**Decisión Santiago:** captura manual validada.  
Puede capturar/validar quien cargue el proyecto: Santiago, Mau, Thiago o Eduardo.  
No inferir desde oferta.

Mau: **VALIDO**

### 4. Margen actualizado
**Decisión Santiago:** comparar **Presupuestado vs Real**.

Mau: **VALIDO**

---

## B. IVA

### 5. Base de utilidad/margen
**Decisión Santiago:** utilidad y margen **sin IVA**.

Mau: **VALIDO**

### 6. Precio unitario de OC
**Decisión Santiago:** `precioUnit` se captura **sin IVA**.

Presentación obligatoria:
- Subtotal
- IVA
- Total

Mau: **VALIDO**

### 7. IVA unificado
**Decisión Santiago:** sí, una regla/base común de IVA y eliminación de criterios dispersos.

Mau: **VALIDO**

---

## C. Anticipos, retornos y fianzas

### 8. Anticipos
**Decisión Santiago:** por ahora **solo proyección**.  
No tesorería real ni activo/pasivo real.

Mau: **VALIDO**

### 9. Retornos
**Decisión Santiago:** costo del proyecto.

Desglose:
- subtotal retorno
- IVA
- total retorno

Costo adicional:
- **facturero = 4% del subtotal de la factura antes de IVA**

Mau: **VALIDO**

### 10. Fianzas
**Decisión Santiago:** costo del proyecto, reconocido **completo al contratar/emitir**.

Mau: **VALIDO**

### 11. F08 / Flujo
**Decisión Santiago:** autorizado corregir en Preview:
- usar `{base, valor}`;
- dejar de usar `monto` donde no existe;
- retirar `×1.16` fijo indiscriminado;
- usar criterio IVA unificado.

Mau: **VALIDO**

---

## D. Capital y financiamiento

### 12. Costo de capital
**Decisión Santiago:** solo cuando el proyecto use fondeo.  
Usar el **costo real de la fuente de fondeo** del proyecto.

Mau: **VALIDO**

### 13. Capital invertido
**Decisión Santiago:** consolidar:
- pagos realizados
- menos cobros recibidos
- más inventario asignado al costo
- más otros desembolsos reales

Mantener desglose + total.

Mau: **VALIDO**

### 14. Rentabilidad sobre capital
**Decisión Santiago:** mostrar ambas:
1. utilidad real / capital invertido
2. utilidad real anualizada / capital promedio invertido

Mau: **VALIDO**

---

## E. Inventario, indirectos e intercompañía

### 15. Inventario previo
**Decisión Santiago:** costo histórico real de compra.

Mau: **VALIDO**

### 16. Gastos indirectos
**Decisión Santiago:** asignación **manual por proyecto**.

Mau: **VALIDO**

### 17. Intercompañía
**Decisión Santiago:** tratamiento caso por caso, captura explícita.  
En consolidado del grupo: **eliminar efectos intercompañía** para evitar doble conteo.

Mau: **VALIDO**

---

## F. Vista, tesorería, legado y permisos

### 18. Vista principal
**Decisión Santiago:** utilidad económica y flujo siempre separados.  
Orden: utilidad primero, flujo después.

Mau: **VALIDO**

### 19. Pagos y cobros
**Decisión Santiago:** captura directa en LicitaPro distinguiendo:
- fecha estimada
- fecha real
- monto estimado
- monto real
- estatus

Mau: **VALIDO**

### 20. `project_financials`
**Decisión Santiago:** **migrar**, no reutilizar directamente como fuente maestra.  
Primero inventario/mapeo/dry-run/reconciliación. No borrar datos productivos.

Mau: **VALIDO**

### 21. Permisos de Economía
**Decisión Santiago:** Mau tendrá acceso financiero diferenciado mediante permisos.  
Separar:
- lectura
- escritura

No abrir Economía estratégica al resto de empleados por defecto.

Mau: **VALIDO**

---

## Gate

No se autoriza modificar fórmulas productivas ni integrar a Production hasta que:

1. Mau valide/corrija estos criterios.
2. Se incorporen las correcciones acordadas.
3. Se diseñe e implemente en Preview.
4. CI/DB-CI y QA financiero queden en verde.
5. Santiago autorice integración productiva.

**ESTADO: VALIDACIÓN DE MAU CERRADA. IMPLEMENTACIÓN TÉCNICA EN PREVIEW AUTORIZADA. PRODUCTION NO AUTORIZADA.**
