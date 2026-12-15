# CUESTIONARIO FINANCIERO — LP-2027-PKG-03 / DEV-008

Estado: **P03-06 PENDIENTE DE RESPUESTA DE SANTIAGO Y MAU**.

Este cuestionario no cambia fórmulas. Cada respuesta futura habilitará o descartará una decisión de modelado; mientras tanto, las capas C, D y E permanecen "No disponible" cuando dependen del criterio.

## Ingresos y costos

1. **Reconocimiento del ingreso.** Fuente actual: oferta en `quote_versions2027.snapshot.calc`; facturación en `vehicle.facturaGobierno`; estado de entrega/cobro sin monto.  
   Opciones: contrato / entrega con acta / factura al cliente / cobro.  
   Consecuencia: define desde qué evento la capa C puede reconocer ingreso; no altera la oferta presupuestada A.

2. **Reconocimiento del costo.** Fuente actual: OC `ordenesCompra[].partidas`, recepción Preview PKG-02, `facturaAgencia/facturaEquipo`; no existe pago real.  
   Opciones: OC / recepción / factura proveedor / pago.  
   Consecuencia: define qué evento alimentará costo real C; OC seguirá siendo compromiso B.

3. **Importe contratado.** Fuente actual: no existe; solo oferta presentada/autorizada.  
   Opciones: capturarlo desde contrato / captura manual validada / mantener no disponible. Indicar quién captura y valida.  
   Consecuencia: habilita "Venta contratada"; hasta entonces permanece null.

4. **Margen actualizado.** Fuente actual: margen proyectado de `calcCotizacion`; no hay criterio real aprobado.  
   Opciones: presupuestado vs comprometido / presupuestado vs real / ambos; indicar base de IVA.  
   Consecuencia: habilita comparación explícita sin mezclar bases.

## IVA

5. **Base económica.** ¿Las cifras de utilidad económica se expresan sin IVA y el IVA queda en tesorería?  
   Fuente actual: `calcCotizacion` expone venta con y sin IVA; el código contiene criterios múltiples.  
   Consecuencia: fija la base de presentación A–C.

6. **`precioUnit` de OC.** Fuente actual: `ordenesCompra[].partidas[].precioUnit`; el código actual suma cantidad × precioUnit sin evidencia de base IVA uniforme.  
   Opciones: incluye IVA / no incluye IVA / mixto. Si es mixto: corregir captura o solo rotular.  
   Consecuencia: solo con base definida se podrá totalizar B.

7. **Unificación del IVA.** Diagnóstico: múltiples definiciones/uso fijo, incluido `Flujo.js`.  
   ¿Se autoriza unificar en una sola constante con prueba de equivalencia?  
   Consecuencia: si no, DEV-008 mantiene rótulos y no toca IVA.

## Anticipos, retornos y fianzas

8. **Anticipos recibidos/otorgados.** Fuente actual: solo proyección en `Flujo.js`.  
   Opciones: tesorería / activo-pasivo / solo flujo proyectado.  
   Consecuencia: define futura capa D/E.

9. **Retornos.** Fuente: `cotizacion.retornos` con `{base,valor}`; `Flujo.js` usa `monto` y ×1.16.  
   Opciones: costo proyecto / deducción venta / partida financiera; indicar IVA.  
   Consecuencia: define tratamiento futuro; hoy solo rótulo F08.

10. **Fianzas.** Fuente: `cotizacion.fianzas`; mismo defecto F08 en Flujo.  
    Opciones: costo proyecto / costo financiero; reconocimiento al contratar / prorrateado.  
    Consecuencia: define capa C/E futura.

11. **Defecto F08.** ¿Se autoriza corregir `Flujo.js` para leer `{base,valor}` en vez de `monto` y revisar el ×1.16 fijo?  
    Consecuencia: cambiaría cifras proyectadas; requiere aprobación expresa antes de tocar código.

## Financiamiento y capital

12. **Costo de capital.** Fuente actual: no existe.  
    ¿Se imputa a proyectos? Definir tasa, responsable y fecha de inicio.  
    Consecuencia: habilita E; sin decisión permanece no disponible.

13. **Capital invertido.** Fuente actual: no existe consolidación aprobada.  
    Opciones: pagos menos cobros acumulados / inventario asignado al costo / otra.  
    Consecuencia: define la métrica capital.

14. **Rentabilidad sobre capital invertido.** Fuente actual: no existe.  
    Definir fórmula y periodo.  
    Consecuencia: habilita rentabilidad de E; no se calcula antes.

## Inventario, indirectos e intercompañía

15. **Inventario comprado antes del proyecto.** Fuente actual: PKG-02 distingue inventario y asignación.  
    Opciones de costo al proyecto: histórico / reposición / histórico + carga financiera.  
    Consecuencia: define costo real C de unidades preexistentes.

16. **Gastos indirectos.** Fuente actual: no existe estructura.  
    ¿Se asignan? Definir criterio: no asignar / por proyecto / por ventas / horas / otro.  
    Consecuencia: define si entran a C.

17. **Intercompañía.** Fuente actual: PKG-02 solo marca "requiere operación intercompañía formal"; no transfiere propiedad.  
    Definir precio de transferencia, documento y eliminación en consolidado.  
    Consecuencia: determina tratamiento B/C y consolidado; hasta entonces solo marca.

## Utilidad y flujo

18. **Vista principal.** ¿Primero utilidad económica o flujo de efectivo? ¿Siempre separados?  
    Fuente actual: DEV-008 los mantiene en capas distintas.  
    Consecuencia: solo cambia prioridad de presentación, no fórmulas.

19. **Pagos y cobros reales.** Fuente actual: no existen montos/fechas estructurados de pago/cobro; `Cobrada` es solo estado.  
    Opciones: captura en LicitaPro / integración desde sistema externo (indicar cuál).  
    Consecuencia: define arquitectura futura de D.

20. **`project_financials`.** Producción tiene 30 filas; el diagnóstico de código no encontró lector funcional.  
    Opciones: deprecar / migrar / reutilizar como fuente.  
    Consecuencia: define si se conserva o retira en una fase productiva posterior; DEV-008 no la usa hoy.

## Seguridad

21. **Lectores de Economía.** Fuente actual: permisos financieros estratégicos son admin-only; el empleado recibe `null` de la nueva capa.  
    ¿Se mantiene solo admin? ¿Mau necesita lectura financiera diferenciada de escritura?  
    Consecuencia: cualquier rol o permiso nuevo requerirá autorización explícita; PKG-03 no amplía permisos.

## Regla de cierre

Hasta que Santiago y Mau respondan:
- venta contratada = No disponible;
- costos reales = No disponible;
- margen actualizado = No disponible;
- cobranza/pagos reales = No disponible salvo evidencia documental sin reconocimiento económico;
- capital/financiamiento/rentabilidad = No disponible;
- Flujo = solo **"Proyección — no es tesorería real — defecto F08 conocido"**.
