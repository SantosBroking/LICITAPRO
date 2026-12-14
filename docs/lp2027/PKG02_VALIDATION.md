# LP-2027-PKG-02 — Guion único de validación funcional

## Estado de seguridad

- Production sin cambios.
- main sin cambios.
- Camp OS sin cambios.
- migraciones remotas: NO.
- persistencia productiva: OFF.
- PR #5 debe permanecer DRAFT / OPEN / NOT MERGED.

## Registro de decisiones pendientes

| ID | Decisión | Preview mientras tanto |
|---|---|---|
| P02-01 | Identidad/perfil de Chiquis | no se crea perfil |
| P02-02 | Quién registra recepciones | solo admin |
| P02-03 | Quién reserva/asigna/libera/reasigna | solo admin |
| P02-04 | Caducidad de reservas | sin caducidad |
| P02-05 | Solicitud de compra | no existe en modelo |
| P02-06 | Autorización OC sin proyecto | reglas actuales admin; DF-001 no aplica |
| P02-07 | OC sin proyecto al vincularse | solo referencia |
| P02-08 | Sobre-recepción | registrar + incidencia |
| P02-09 | Separar entrega/cobro definitivo | columnas derivadas solo lectura |
| P02-10 | Sociedad propietaria legacy | Dato no disponible |
| P02-11 | Operación intercompañía formal | solo marca |
| P02-12 | Borrado en cascada / duro | **PENDIENTE; sin cambio productivo** |
| P02-13 | Cantidad contratada | Dato no disponible cuando no existe |
| P02-14 | Ubicación módulo 4 pestañas | hipótesis aplicada |
| P02-15 | purchase_orders vs JSON para OC sin proyecto | purchase_orders reutilizada |
| P02-16 | Activar persistencia productiva | OFF |

## 15 escenarios automáticos

Los 15 IDs están cubiertos por `src/demo/fixtures_pkg02.test.js` y fixtures supply/inventory:
1. inventario cubre proyecto sin compra;
2. inventario + compra;
3. OC sin proyecto;
4. recepción parcial;
5. vehículo recibido no asignado;
6. reserva → asignación;
7. doble asignación bloqueada;
8. taller separado de ejecución;
9. entregado pendiente de cobro;
10. producto por cantidades;
11. servicio sin inventario;
12. intercompañía marcada;
13. empleado sin costos/escritura;
14. compatibilidad legacy;
15. iPhone / acciones 44 px + fixtures compatibles.

## Guion Santiago (~20 min)

1. Entrar al Preview acumulativo como Santiago.
2. **Inventario y abastecimiento → Compras**: revisar necesidades sin cubrir, pendientes de recepción e incidencias; buscar por proveedor/folio.
3. Abrir **OC-DEMO-001**: revisar comprado/recibido/pendiente y registrar la recepción restante con evidencia demo.
4. Abrir **Recepciones** y corregir/devolver: verificar contramovimiento y original visible como corregido.
5. Crear **OC sin proyecto** y confirmar que no aparece proyecto nuevo.
6. **Existencias**: filtrar sociedad, revisar vehículo, siete dimensiones e historial.
7. Reservar y asignar unidad; intentar doble asignación y verificar bloqueo con proyecto en conflicto.
8. Revisar escenario intercompañía: marca visible, sin transferencia de propiedad.
9. Revisar producto por cantidades y servicio sin inventario.
10. Abrir proyecto escenario combinado: Abastecimiento, Ejecución y Entregas muestran fuentes separadas; Main Page muestra Compradas/Recibidas cuando hay fuente y no inventa porcentajes.
11. Como Mauricio/Eduardo: confirmar lectura sin costos y ausencia de escrituras.
12. En iPhone: repetir OC parcial, ficha de vehículo y doble asignación.
13. Revisar PR #5: DRAFT / OPEN / NOT MERGED; CI y DB-CI acumulativos verdes.

## Cierre esperado

**LP-2027-PKG-02 COMPLETADO — DEV-005 Y DEV-006 INTEGRADOS EN lp2027/dev-001 — 15 ESCENARIOS VERIFICADOS — SIN MIGRACIONES REMOTAS — PERSISTENCIA PRODUCTIVA OFF — PRODUCCIÓN SIN CAMBIOS — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA**
