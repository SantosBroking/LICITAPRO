# LP-2027-QA-04 — Cierre de decisiones financieras QA

Estado: **Santiago + Mau aprobados para implementación en Preview. Production NO autorizada.**

Baseline de entrada: `2fae8367497d21f798a22d7b264f2746c4598d50`.

## Decisiones cerradas

- **QA-D1 — Inventario previo.** El costo histórico asignado entra como costo económico del proyecto y como capital desde su fecha de asignación. Si coexiste con OC, el resultado queda bloqueado hasta confirmar que no hay doble conteo.
- **QA-D2 — Resultado en curso.** Antes del cierre financiero explícito se muestra **Resultado reconocido a la fecha — PARCIAL**. Utilidad y margen finales requieren cierre financiero con fecha.
- **QA-D4 — ROIC.** Capital expuesto actual se separa de la posición neta. ROIC simple usa utilidad final / máximo capital expuesto. El anualizado usa capital positivo promedio ponderado por días y no se muestra con menos de 30 días.
- **QA-D5 — Permisos.** `economics_read` y `economics_write` son overrides persistentes nullable. NULL conserva el comportamiento por rol. Mau: lectura sí, escritura no. Payload, navegación y editor usan el mismo contrato.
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
