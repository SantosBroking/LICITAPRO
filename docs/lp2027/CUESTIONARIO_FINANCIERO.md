# CUESTIONARIO FINANCIERO — LP-2027-PKG-03 / DEV-008

Estado: **P03-06 — 21 DECISIONES RESPONDIDAS POR SANTIAGO. PENDIENTE VALIDACIÓN DE MAU EN CRITERIOS FINANCIEROS QUE REQUIERAN SEGUNDA APROBACIÓN ANTES DE CAMBIAR FÓRMULAS/PRODUCTION.**

Este cuestionario no cambia fórmulas. Cada respuesta futura habilitará o descartará una decisión de modelado; mientras tanto, las capas C, D y E permanecen "No disponible" cuando dependen del criterio.

## Ingresos y costos

1. **Reconocimiento del ingreso.**  
   **DECISIÓN SANTIAGO: D — COBRO.** El ingreso real se reconoce cuando existe cobro real. Contrato, entrega y factura son hitos/evidencia, pero no reconocimiento del ingreso real.  
   Consecuencia: capa C/D deberá distinguir facturación de ingreso reconocido; mientras no exista registro de monto/fecha de cobro, el ingreso real permanece No disponible.

2. **Reconocimiento del costo.**  
   **DECISIÓN SANTIAGO: A — ORDEN DE COMPRA.** El costo se reconoce desde la OC.  
   Consecuencia: la OC deja de ser solo referencia de compromiso para la lectura económica y pasa a ser el evento de reconocimiento del costo según criterio de negocio. Debe mantenerse separado del pago real y de la recepción física.

3. **Importe contratado.**  
   **DECISIÓN SANTIAGO: B — CAPTURA MANUAL VALIDADA.**  
   Responsable: la persona que cargue el proyecto; usuarios autorizados mencionados: **Mau, Santiago, Thiago o Eduardo**. La misma persona que carga el proyecto valida el importe capturado.  
   Consecuencia: habilita "Venta contratada" cuando exista captura explícita y validada; nunca se infiere desde la oferta.

4. **Margen actualizado.**  
   **DECISIÓN SANTIAGO: B — PRESUPUESTADO VS REAL.**  
   Presentación requerida: cada cifra económica relevante debe mostrar **Subtotal + IVA + Total**, evitando una cifra agregada sin desglose.  
   Consecuencia: el margen actualizado comparará presupuesto contra real una vez que las reglas de IVA/base económica queden cerradas en las decisiones 5–7.

## IVA

5. **Base económica.**  
   **DECISIÓN SANTIAGO: SÍ — utilidad y margen se expresan sin IVA.** El IVA se presenta separado como componente fiscal/tesorería.  
   Consecuencia: la base económica de utilidad/margen será neta de IVA; la interfaz mostrará Subtotal + IVA + Total.

6. **`precioUnit` de OC.**  
   **DECISIÓN SANTIAGO: SIN IVA.** El precio unitario capturado en la OC se interpreta como subtotal/base antes de IVA.  
   Presentación obligatoria: **Subtotal + IVA + Total** al cierre de la OC.  
   Consecuencia: la capa B podrá totalizar comprometido con una base homogénea, una vez que el IVA unificado quede aplicado.

7. **Unificación del IVA.**  
   **DECISIÓN SANTIAGO: SÍ.** Se autoriza unificar el criterio de IVA en una sola regla/base común y eliminar criterios dispersos, siempre mostrando **Subtotal + IVA + Total**.  
   Restricción: no modificar todavía `Flujo.js`/F08 hasta cerrar la decisión 11.  
   Consecuencia: se autoriza preparar la corrección técnica de IVA fuera de Flujo, con prueba de equivalencia y sin cambiar Production.

## Anticipos, retornos y fianzas

8. **Anticipos recibidos/otorgados.**  
   **DECISIÓN SANTIAGO: C — SOLO PROYECCIÓN POR AHORA.** No se registra todavía como tesorería real ni como activo/pasivo.  
   Consecuencia: permanece únicamente en Flujo/proyección hasta que exista una fuente real aprobada.

9. **Retornos.**  
   **DECISIÓN SANTIAGO: A — COSTO DEL PROYECTO.**  
   Presentación obligatoria: **Subtotal + IVA + Total**.  
   Regla adicional indicada por Santiago: el costo de hacer efectivo el retorno se captura **sin IVA** como **4% del importe de la factura antes de IVA**.  
   **REQUIERE VALIDACIÓN fiscal/contable antes de automatizar en producción.**  
   Consecuencia: el retorno formará parte del costo del proyecto, separado de la venta y de tesorería, y no se convertirá en fórmula productiva hasta validar su tratamiento.

10. **Fianzas.**  
    **DECISIÓN SANTIAGO: A — COSTO DEL PROYECTO.**  
    Pendiente únicamente definir el momento de reconocimiento: completo al contratar vs prorrateado durante el proyecto.  
    Consecuencia: se clasifica en C como costo del proyecto; no se implementa todavía el timing hasta cerrar esa subdecisión.

11. **Defecto F08.**  
    **DECISIÓN SANTIAGO: SÍ — CORRECCIÓN AUTORIZADA EN PREVIEW.** Se autoriza corregir `Flujo.js` para leer los campos reales `{base, valor}` y eliminar el uso indiscriminado del `×1.16` fijo, sustituyéndolo por el criterio unificado de IVA aprobado en 5–7.  
    Restricción: cambio solo en desarrollo/Preview; Production permanece intacta hasta autorización posterior.  
    Consecuencia: las cifras proyectadas de retornos/fianzas podrán recalcularse correctamente bajo el criterio aprobado.

## Financiamiento y capital

12. **Costo de capital.**  
    **DECISIÓN SANTIAGO: SÍ, CUANDO EL PROYECTO USE FONDEO.** El costo financiero se toma del **costo real de la fuente de fondeo utilizada** para ese proyecto; no se usa una tasa genérica única.  
    Consecuencia: la capa E podrá reconocer costo financiero cuando exista una fuente de fondeo identificada con su costo/tasa y periodo aplicable.

13. **Capital invertido.**  
    **DECISIÓN SANTIAGO: C — AMBOS COMPONENTES CONSOLIDADOS.** Incluir pagos realizados menos cobros recibidos **más** inventario asignado al costo y otros desembolsos reales.  
    Presentación: mantener el desglose por componente y mostrar también el total consolidado.  
    Consecuencia: define la métrica de capital invertido del proyecto sin perder trazabilidad de su composición.

14. **Rentabilidad sobre capital invertido.**  
    **DECISIÓN SANTIAGO: C — AMBAS.** Mostrar:
    - utilidad real / capital invertido;
    - utilidad real anualizada / capital promedio invertido.  
    Consecuencia: la capa E deberá presentar retorno absoluto sobre capital y eficiencia temporal por separado.

## Inventario, indirectos e intercompañía

15. **Inventario comprado antes del proyecto.**  
    **DECISIÓN SANTIAGO: A — COSTO HISTÓRICO REAL DE COMPRA.**  
    Consecuencia: cuando una unidad preexistente se asigne a un proyecto, la capa C tomará su costo histórico real; no se revaloriza a reposición ni se añade automáticamente carga financiera.

16. **Gastos indirectos.**  
    **DECISIÓN SANTIAGO: ASIGNACIÓN MANUAL POR PROYECTO.** Cada proyecto podrá llevar un monto de gastos indirectos capturado explícitamente; no se usa reparto automático por ventas, horas ni porcentaje fijo.  
    Consecuencia: la capa C incluirá solo el gasto indirecto manualmente asignado y trazable a ese proyecto.

17. **Intercompañía.**  
    **DECISIÓN SANTIAGO: C — DEPENDE DEL CASO Y DEBE CAPTURARSE EXPLÍCITAMENTE.** No se presume costo ni precio de transferencia estándar.  
    **Subdecisión cerrada — Santiago: SÍ.** Las operaciones intercompañía se eliminan en el consolidado de grupo para evitar doble conteo, manteniendo intacto el registro individual de cada empresa.  
    Consecuencia: B/C deberán registrar explícitamente el criterio aplicado a cada operación; en consolidación de grupo se eliminan los efectos intercompañía.

## Utilidad y flujo

18. **Vista principal.**  
    **DECISIÓN SANTIAGO: C — UTILIDAD ECONÓMICA Y FLUJO SIEMPRE SEPARADOS.** Prioridad de presentación: utilidad económica primero; flujo de efectivo después.  
    Consecuencia: la UI mantendrá ambas lecturas visibles pero nunca mezcladas en una sola métrica.

19. **Pagos y cobros reales.**  
    **DECISIÓN SANTIAGO: A — CAPTURA EN LICITAPRO.**  
    Requisito adicional: normalmente existen **fechas estimadas de cobro y pago**, por lo que el modelo deberá distinguir al menos:
    - fecha estimada;
    - fecha real;
    - monto estimado;
    - monto real;
    - estatus.  
    Consecuencia: la capa D se diseñará con captura operativa directa en LicitaPro y separación explícita entre proyección y tesorería real.

20. **`project_financials`.**  
    **DECISIÓN SANTIAGO: B — MIGRAR.** La tabla existente no se adopta como fuente maestra automática. Primero se revisa su contenido útil, se migra a la nueva estructura financiera aprobada y después queda como legado/histórico según corresponda.  
    Restricción: no borrar ni alterar datos productivos durante la fase de preparación; cualquier migración productiva requerirá autorización separada.  
    Consecuencia: la siguiente fase deberá definir mapeo, compatibilidad y estrategia de migración segura.

## Seguridad

21. **Lectores de Economía.**  
    **DECISIÓN SANTIAGO: B — MAU CON ACCESO FINANCIERO DIFERENCIADO MEDIANTE PERMISOS.**  
    Requisito: separar explícitamente permisos de **lectura** y **escritura** de Economía, sin ampliar acceso financiero estratégico al resto de empleados por defecto.  
    Consecuencia: la siguiente implementación deberá introducir control granular de permisos para Economía; cualquier usuario adicional requerirá asignación explícita.

## Regla de cierre

**SANTIAGO: 21/21 DECISIONES RESPONDIDAS.**

Antes de implementación productiva:
- Mau debe validar los criterios financieros que requieran segunda aprobación.
- No cambiar fórmulas, IVA productivo, F08 productivo ni migrar `project_financials` sin paquete técnico + QA + autorización.
- Production permanece intacta.
- Preview puede usarse para implementación y validación técnica de las decisiones aprobadas.

Estado de decisión:
**P03-06 — CERRADO POR SANTIAGO / PENDIENTE VALIDACIÓN DE MAU PARA IMPLEMENTACIÓN FINANCIERA PRODUCTIVA.**