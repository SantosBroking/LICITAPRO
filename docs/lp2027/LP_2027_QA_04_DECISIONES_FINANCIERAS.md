# LP-2027-QA-04 — Cierre de decisiones financieras QA

Estado: **Santiago + Mau aprobados para implementación en Preview. Production NO autorizada.**

Baseline de entrada: `2fae8367497d21f798a22d7b264f2746c4598d50`.

## Decisiones cerradas

- **QA-D1 — Inventario previo.** El costo histórico asignado entra como costo económico del proyecto y como capital desde su fecha de asignación. Si coexiste con OC, el resultado queda bloqueado hasta confirmar que no hay doble conteo.
- **QA-D2 — Resultado en curso.** Antes del cierre financiero explícito se muestra **Resultado reconocido a la fecha — PARCIAL**. Utilidad y margen finales requieren cierre financiero con fecha.
- **QA-D4 — ROIC.** Capital expuesto actual se separa de la posición neta. ROIC simple usa utilidad final / máximo capital expuesto. El anualizado usa como base el capital positivo promedio ponderado por días.
- **QA-D4b — Periodo mínimo de anualización: PENDIENTE (Santiago + Mau).** *Corrección QA-04A:* la versión anterior de este documento afirmaba "no se muestra con menos de 30 días" como regla aprobada. **No existe aprobación específica de ese umbral** (QA-01 lo dejó explícitamente pendiente). Mientras QA-D4b siga abierto, el ROIC anualizado se muestra **No disponible** con el motivo "Periodo mínimo para anualización pendiente de validación Santiago + Mau"; la base (capital promedio positivo y días observados) se conserva. Pruebas impiden reintroducir un umbral numérico sin decisión.
- **QA-D5a — Lectura/escritura de `finance2027`: CERRADO EN PREVIEW.** `economics_read` y `economics_write` son overrides persistentes nullable. NULL conserva el comportamiento por rol. Mau: lectura de `finance2027` sí; edición de la captura financiera no. Payload, navegación y editor usan el mismo contrato.
- **QA-D5b — Autoridad para administrar permisos financieros: PENDIENTE DE DECISIÓN PRODUCTIVA.** *Corrección QA-04A (R-02):* Mau sigue siendo `admin`. Un admin puede gestionar usuarios (incluido su propio override) y conserva el resto de capacidades de admin (cotizador completo, precios de OC, borrar proyectos). Por lo tanto `economics_write=false` **no es una frontera de seguridad** frente a un administrador: solo limita la edición de la captura financiera en la interfaz y en `save-project`. No se describe a Mau como "read-only" garantizado. No se crea rol, tabla ni capability nueva hasta decidir QA-D5b.
- **R-03 (QA-04A) — Empleados:** hasta que exista un diseño explícito de revisor financiero, no se puede asignar `economics_read=true` ni `economics_write=true` a usuarios con `role='empleado'` (guard server-side en `api/admin-users.js`, demo y Admin UI).
- **QA-D6 — CxP.** `pagos estimados - pagos reales` pasa a llamarse **Saldo de pagos programados**. CxP = obligación reconocida por OC menos pagos reales vinculados a esa OC. Si hay pago real sin vínculo confiable, CxP = No disponible.
- **UX-P03.** Un intento negativo se bloquea como secuencia completa; `-500` no puede terminar convertido en `500`.

## Implementación

Preview-only:
- `finance2027` versión 4: cierre financiero, reconciliación de inventario y `obligationRef` en pagos.
- Economía separa resultado parcial/final, capital actual/máximo/promedio y saldo programado/CxP.
- Permisos Economía gestionables desde Admin.
- Propuesta SQL reversible `007_economics_permissions_up/down.sql`.
- No se modifican `calc.js` ni `commercial_breakdown.js`.
- No se añade función API top-level.

## QA local

- `src/lib`: **183/183 PASS**.
- `src/demo`: **81/81 PASS**.
- Total: **264/264 PASS**.
- PostgreSQL efímero: baseline + 001–007 + invariantes: PASS.
- Reversión 007→001 + `test_down.sql`: PASS.
- Reaplicación x2 / idempotencia: PASS.
- PostgreSQL local usado para preflight: 18; GitHub DB-CI PostgreSQL 16 sigue siendo el gate autoritativo.

## Restricciones

- Migraciones remotas: **0**.
- Writes productivos: **0**.
- Main: **sin cambios**.
- Production: **sin cambios**.
- PR #5 debe permanecer **DRAFT / OPEN / NOT MERGED**.
- La migración 007 no se aplica remotamente sin autorización productiva separada.
