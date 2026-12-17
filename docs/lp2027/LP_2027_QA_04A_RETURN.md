# LP-2027-QA-04A — Cierre controlado de hallazgos de revisión independiente (RETURN)

| | |
|---|---|
| **Ejecutó** | Claude (LICITACIONES CORE) |
| **Fecha** | 16-dic-2026 |
| **Rama** | `lp2027/dev-001` |
| **Base inicial** | `1cd69b0d6cfa809a56ae86b7f91afbc8c942c495`. Revalidada con `git ls-remote`: rama y `refs/pull/5/head` en `1cd69b0`; `main` en `f163c41` |
| **Publicación** | Esta sesión **no tiene permiso de push** (la app de GitHub de Claude no está instalada en la organización). Se entrega la serie `LP-2027-QA-04A_serie.mbox` para aplicar sin cambios sobre `1cd69b0` |

## Commits (en orden)

| # | Commit | Alcance |
|---|---|---|
| 1 | `(lp2027-qa04a) R-04/QA-D4b: annualized ROIC unavailable until minimum period is decided` | `economics2027.js`, pruebas y retracción en el documento de decisiones QA-04 |
| 2 | `(lp2027-qa04a) R-03: block Economía overrides for empleado users (server, demo, Admin UI)` | Guard nuevo en `economics_permissions2027.js`, `api/admin-users.js`, `demo/api.js`, `Admin.js` y pruebas |
| 3 | `(lp2027-qa04a) R-02: split QA-D5 into D5a (closed in Preview) and D5b (pending)…` | Documentación |
| 4 | `(lp2027-qa04a) R-01: register and automate Gate 007 (apply 007 → verify → deploy)` | `verify_007_preflight.sql`, RUNBOOK, `db-ci.yml` y prueba |
| 5 | `(lp2027-qa04a) R-05: prove no self-update on user_profiles; fix stray Hebrew word…` | `test_007` y comentario de la 007 |
| 6 | `(lp2027-qa04a) docs: QA-04A return` | Este documento |

## R-01: Gate 007, registrado y automatizado

**Script nuevo** `sql/lp2027/verify_007_preflight.sql`, de solo lectura. Comprueba que las dos columnas existen, son `boolean` y aceptan NULL, y que se pueden leer. Si falta algo, termina con error ("GATE 007 NO CUMPLIDO… NO desplegar").

**RUNBOOK, sección Gate 007:**
- **Archivos que dependen de las columnas:**
  - `src/lib/supabase.js`;
  - `api/get-workspace-data.js`;
  - `api/admin-users.js`.
- **Orden obligatorio:** aplicar la 007 → verificar → desplegar el código.
- **Criterio de aborto.**
- **Rollback:** se revierte **primero la aplicación**. **No** se ejecuta automáticamente `007_down`.

**DB-CI comprueba los dos sentidos del gate:**
- pasa con la 007 aplicada;
- **debe fallar** sobre el esquema revertido.

**Prueba en Node.** Cualquier archivo nuevo que consulte esas columnas tiene que estar registrado en el gate. Además, el script de verificación no puede contener sentencias de escritura.

**No se implementó un fallback de esquema. No se ejecutó SQL remoto.**

## R-03: Economía bloqueada para usuarios Empleado

`validateEconomicsOverride2027` valida el **estado resultante** del cambio (rol + overrides). Un usuario `empleado` con `economics_read` o `economics_write` en `true` se rechaza. También se rechaza degradar a empleado a alguien que conserve un override en `true`.

**Dónde se aplica la regla:**
- **Servidor** (`api/admin-users.js`): devuelve 409 **antes** del PATCH.
- **Demo:** devuelve 409.
- **Admin UI:** las opciones aparecen deshabilitadas para un Empleado, con una nota.

**Sin cambios:**
- los empleados sin permiso se comportan igual;
- los payloads A/B no se amplían;
- no se crearon roles, tablas ni capabilities nuevos.

**Pruebas:**
- la regla pura;
- demo: 409, estado intacto y el payload de Eduardo sigue sin `finance2027`;
- la degradación a empleado queda bloqueada;
- un override de lectura sobre un admin sí se permite;
- **handler real del servidor con `fetch` simulado:** 409 y ningún PATCH. Sin el guard fallan 3 de 5 pruebas.

## R-02 / QA-D5: separado en D5a y D5b

| Decisión | Estado |
|---|---|
| **QA-D5a** (lectura y escritura de `finance2027`) | **Cerrado en Preview** |
| **QA-D5b** (autoridad para administrar permisos financieros) | **Pendiente de decisión productiva** |

- La documentación (decisiones QA-04, especificación §21.18) y la Admin UI **ya no afirman** que Mau sea "read-only" como garantía de seguridad.
- Con Mau como `admin`, `economics_write=false` solo limita la edición de la captura financiera.
- **QA-D5b no se declara cerrado.**

## R-04 / QA-D4b: umbral no aprobado retirado

- `rentabilidad_capital_anualizada` aparece **siempre "No disponible"**, con el motivo "Periodo mínimo para anualización pendiente de validación Santiago + Mau".
- La base se conserva en `basis`: capital promedio positivo, días observados y si la utilidad final está disponible.
- **El ROIC simple** (utilidad final / capital máximo expuesto) **no cambia**.
- Se retiró del documento de decisiones la afirmación del mínimo de 30 días.
- **Pruebas:** casos de 1, 5, 30 y 365 días, más una guarda que impide reintroducir un umbral numérico o un texto de "mínimo N días".

## R-05: hardening

**`test_007`** comprueba:
- que RLS está activo;
- que no hay ninguna política INSERT, UPDATE, DELETE ni ALL sobre `user_profiles`;
- con una **prueba de comportamiento**, que un empleado autenticado no puede darse Economía ni cambiar su rol, aunque tenga el privilegio UPDATE a nivel tabla (como en el default de Supabase).

**Prueba negativa local:** al agregar una política de UPDATE, el test falla.

**Comentario de la 007:** la palabra en hebreo se corrigió a "PROPUESTA únicamente". No hay cambio de DDL.

**Hallazgo bajo documentado, sin cambios:** el directorio de usuarios activos deja ver quién tiene overrides de Economía.

## Pruebas (local, sobre el árbol final)

| Verificación | Resultado |
|---|---|
| `src/lib` | **190/190** (antes 183) |
| `src/demo` | **86/86** (antes 81) |
| Total | **276/276** |
| DB-CI local (Postgres 16, todos los pasos de `db-ci.yml`) | **14/14 PASS**: base + 001–007, invariantes, gate 007 en ambos sentidos, concurrencia, reversión, reaplicación ×2 y backfill |
| `git diff --check` | OK |
| `node --check` de los entrypoints de CI y script de guardia de las 10 APIs | OK |
| Blobs de `CotizacionOperativa`, `data_sanitize` y `permissions` | Sin cambios (iguales a los fijados en CI) |
| SHA-256 de `calc.js` / `commercial_breakdown.js` | OK |
| Funciones API de primer nivel | **10** |

## Pendiente: lo ejecuta quien publique la serie

1. Aplicar la serie:
   ```bash
   git checkout lp2027/dev-001 && git pull --ff-only
   test "$(git rev-parse HEAD)" = "1cd69b0d6cfa809a56ae86b7f91afbc8c942c495"
   git am LP-2027-QA-04A_serie.mbox
   git push origin lp2027/dev-001   # sin --force
   ```
2. Reportar CI push, CI PR, DB-CI y el deployment del Preview.
3. **Smoke Preview (NOT RUN aquí: el Preview exige sesión de Vercel):**
   - Santiago: Economía completa con escritura;
   - Mau: lee Economía y no puede editar la captura;
   - Eduardo: sin Economía y sin `finance2027` en el payload;
   - Admin UI: intentar dar "Lectura" o "Lectura + escritura" a Eduardo → opción deshabilitada; por API, 409;
   - ROIC anualizado: "No disponible" con el motivo de QA-D4b.

## Integridad

- 0 cambios a `main`.
- 0 deploys a Production.
- 0 migraciones remotas.
- 0 escrituras productivas.
- 0 DELETE.
- 0 servicios o variables de entorno nuevos.
- PR #5 sigue **DRAFT / OPEN / NOT MERGED**; esta misión no lo toca.

**QA-D5b sigue pendiente. QA-D4b sigue pendiente. LP-2027 NO READY FOR PRODUCTION.**
