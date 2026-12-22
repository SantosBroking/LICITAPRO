# B5 candidato inicial
Cerrado, grupos V12, confirmaciones y motivo, doble cierre, formulario y Kanban. Cero es pendiente de estimar. V01/V03/V04/V05 sin aplicar. V02 aprobada, archivo fuera del repositorio. Pendientes CI, navegador, persistencia y guardas SQL. Production no autorizada.
La sanitización congelada se conserva byte por byte. Solo la evidencia de estado pasa al endpoint y se valida contra el actor y el historial previo; el listado y ficha esperan respuesta del guardado validado antes de mostrar el nuevo estado.

CI #472: 328 tests, real browser demo cycle passed. SQL 011 candidate guards direct writes and immutable status history; run together with audit trigger in ephemeral CI. No remote migrations. Historical data remains pending V01/V03/V04/V05.