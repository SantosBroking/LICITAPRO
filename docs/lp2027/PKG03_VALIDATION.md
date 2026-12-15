# LP-2027-PKG-03 — VALIDACIÓN ACUMULATIVA Y ESTADO DE CIERRE

## Seguridad

- main: intacto.
- Production: intacto.
- Camp OS: intacto.
- Drive productivo: sin lecturas de contenido ni cambios.
- Migraciones remotas: 0.
- Persistencia comercial/abastecimiento/inventario/documentos: OFF.
- PR #5 debe permanecer DRAFT / OPEN / NOT MERGED.
- Funciones serverless: 10.
- Fórmulas/IVA/Flujo/PDFs protegidos.

## 17 escenarios

1. 8 etapas + Sin etapa, sin recategorizar.
2. Localizado ≠ validado.
3. Validación con usuario/fecha/observación.
4. Vencido solo con vigencia verificable.
5. No aplicable con motivo/usuario.
6. Una factura vinculada a 5 VIN sin copias.
7. Drive fixture inaccesible sin red.
8. .key rechazado y oculto.
9. SATHRI/poderes: documentación identificada, no facultades.
10. Economía A–E separada con fuentes.
11. Sin OC = No disponible, no 0.
12. OC con IVA no verificado = líneas sin total.
13. Cobrado sin monto = cobranza No disponible.
14. Flujo = Proyección / F08.
15. Empleado: Economía null y sin categoría financiera nueva; **payload estricto FALLA porque el baseline conserva costos de proveedor para empleado**.
16. Legacy docs/base64/OC JSON permanece legible sin transformación.
17. iPhone: superficies nuevas de una columna en breakpoint pequeño y acciones de 44 px.

Automatización: `src/demo/fixtures_pkg03.test.js` + pruebas específicas dossier/economics/network.

## QA

- CI aislado acumulativo previo: #218 SUCCESS con la primera versión de escenarios.
- Prueba estricta de payload añadida después: **CI #224 FAILURE en Demo isolation tests**; criterio de detención activado.
- db-ci 006: #67 y #70 SUCCESS en el ciclo acumulativo.
- 006 se aplica, prueba, revierte y reaplica solo en PostgreSQL efímero de CI.
- Hashes protegidos y 10 funciones permanecen bajo CI.

## Decisiones pendientes

### Heredadas
- **P02-12** borrado duro/cascada: BLOQUEO DE SEGURIDAD para cualquier activación productiva de inventario.
- P02-16 persistencia productiva: pendiente/OFF.
- P02-01…P02-15: según RETURN anterior.
- Storage vs Drive: pendiente.
- Arquitectura productiva de cotizaciones/autorizadores/cantidad contratada/entrega vs cobro: pendientes.

### PKG-03
- P03-01 quién valida/no aplicable: Preview admin-only.
- P03-02 manifiesto Corporate Office: ficticio en Preview.
- P03-03 requisitos desde bases: Preview admin + referencia.
- P03-04 base64 heredado: se muestra sin cambios.
- P03-05 sensibles existentes: se bloquean y no se abren.
- P03-06 cuestionario financiero: pendiente de Santiago + Mau.
- P03-07 F08/IVA: sin cambios.

## Cierre técnico — BLOQUEADO

DEV-007 está completo. DEV-008 está implementado en Preview, pero **PKG-03 NO se declara completado** porque el escenario 15 / prueba de payload financiero de empleado falla contra el baseline de permisos existente.

**ESTADO: REQUIERE VALIDACIÓN / DECISIÓN DE SANTIAGO SOBRE VISIBILIDAD DE COSTOS DE PROVEEDOR PARA EMPLEADO.**

Drive productivo intacto · migraciones remotas 0 · persistencia productiva OFF · integración productiva no autorizada.
