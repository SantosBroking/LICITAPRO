# LP-2027-QA-02 — Cierre técnico autorizado de gates pre-QA (RETURN)

| | |
|---|---|
| **Ejecutó** | Claude (LICITACIONES CORE) |
| **Fecha** | 16-dic-2026 |
| **Autorización** | LP-2027-QA-02, Control Tower / Santiago. Corrección controlada solo en `lp2027/dev-001`. No Production |
| **Base** | `7aaa4c0a3bb8bfe6f7d9598d0e370e19b0092b85`, revalidada antes de escribir (`git ls-remote`): rama y `refs/pull/5/head` en `7aaa4c0`, `main` en `f163c41` |

---

## 1. Commits

Están en este orden, cada uno aislado y auditable:

| # | Commit | Alcance |
|---|---|---|
| 1 | `(lp2027-qa02) H-01: exclude finance2027 for non-finance users explicitly + demo/server parity` | `src/lib/data_sanitize.js`, `src/demo/api.js`, `.github/workflows/ci.yml` (solo el hash), prueba nueva |
| 2 | `(lp2027-qa02) P-03: negative cash/indirect amounts never enter calculations; field-level rejection` | `src/lib/finance_model2027.js`, `src/views/FinanceEditor2027.js`, prueba nueva |
| 3 | `(lp2027-qa02) P-04: accounts payable shows No disponible when no payment data exists` | `src/lib/economics2027.js`, prueba nueva |
| 4 | `(lp2027-qa02) docs: close QA-D3 bond timing, add QA-01 preflight evidence, harden dry-run assertions` | `docs/lp2027/CUESTIONARIO_FINANCIERO.md`, `docs/lp2027/LP_2027_QA_01_PREFLIGHT.md`, `src/lib/finance_migration2027.test.js` |
| 5 | `(lp2027-qa02) docs: QA-02 return` | Este documento |

Los SHA finales dependen de cómo se aplique la serie. Ver §8.

## 2. H-01: corregido en el Preview

**P-01b (protegido, autorizado).** `sanitizeProjectForRole` ahora hace `delete limpio.finance2027` para quien no tiene `verCostosInternos`.
- La exclusión es explícita: **ya no depende** de `removeSensitiveKeysDeep` ni del patrón `/financ/i`.
- El modelo efectivo no cambia: admin ve finanzas completas; empleado, ninguna.

**P-01a.** En `workspaceData()` del demo, proyectos y vehículos de no admin pasan además por `removeSensitiveKeysDeep`. Es la misma composición que `api/get-workspace-data.js:151-153`. No amplía acceso.

**CI.** Se actualizó **solo** el blob fijado para `data_sanitize.js`: `26d4e96…` → `df428be…`. El mecanismo de protección se mantiene intacto.

**No se implementaron** `economics_read` ni `economics_write`, porque están pendientes de QA-D5. `permissions.js` no se tocó (blob `6953a74…` igual).

| Reproducción | Antes (`7aaa4c0`) | Después (QA-02) |
|---|---|---|
| Admin captura `finance2027` y Eduardo llama a `get-workspace-data` (demo) | Recibe `finance2027` con `cashEvents`, `funding`, `returnEvents`, `bondEvents`, `intercompany` | **Ausente** del payload |
| `sanitizeProjectForRole(p, empleado)` sin la segunda capa | `finance2027` presente | **Eliminado** |
| Composición del servidor | Ausente, pero solo por coincidencia de patrón | Ausente por exclusión explícita |
| Admin | Completo | Completo, sin regresión |
| Empleado intenta escribir o guarda otro dato | Original intacto | Original intacto |

**Pruebas nuevas** (`src/demo/finance_sanitize_qa02.test.js`, 5 pruebas):
- payload de Eduardo, Mauricio y Victoria;
- sanitización explícita sin la segunda capa;
- admin conserva todo, en el servidor y en el demo;
- empleado no sobrescribe ni borra;
- paridad entre demo y servidor.

Sin el patch, 3 de las 5 fallan.

**Residual documentado.** La exclusión es por nombre de llave. Una llave financiera futura con otro nombre requiere su propia exclusión, o una allowlist de lectura. Queda para el diseño de persistencia financiera, que se decidirá en una fase posterior.

## 3. P-03 (negativos): corregido en el Preview

**Modelo.** Ningún negativo contribuye al cálculo; `validateFinance2027` sigue reportando el dato inválido. Aplica a:
- cobros estimados y reales;
- pagos estimados y reales;
- indirectos;
- la serie de capital promedio.

**Interfaz.** `acceptNonNegativeInput2027` rechaza en el campo cualquier valor negativo o inválido (`badInput`), así que el dato negativo **no llega** a `finance2027`. Ya no se depende solo de `min=0`.
- No hay bloqueo global de `save()`.
- Vaciar el campo sigue permitido.

**Pruebas nuevas** (`src/lib/finance_qa02.test.js`, 5 pruebas):
- cobro de −500;
- pago de −1000;
- indirecto negativo;
- combinación de negativos (capital 0, costo 0, CxP 0, capital promedio no disponible);
- guarda del campo.

## 4. P-04 (CxP, ausencia vs. cero): corregido en el Preview

Cuentas por pagar muestra **"No disponible"** cuando no existe ningún pago con monto estimado o real.
- Un cero real capturado sigue mostrando **$0**.
- Un saldo positivo no cambia: pagos estimados − pagos reales.
- **No se redefinió CxP**; la definición sigue en QA-D6.

**Pruebas nuevas** (`src/lib/economics_qa02.test.js`, 3 pruebas): ausencia, cero real y saldo positivo.

## 5. QA-D3 (fianzas): cerrado documentalmente

- `CUESTIONARIO_FINANCIERO.md`, decisión 10, ahora dice "completo al contratar/emitir; no prorratear".
- Cita `P03_06_VALIDACION_MAU.md` §10 (Mau: VALIDO) y la especificación §8.
- Conserva la traza del texto anterior.
- **Sin cambio de fórmula.**

## 6. Dry-run: PASS reforzado

`finance_migration2027.test.js` ahora afirma explícitamente:
- `cashEventsCreated === 0`;
- `fundingEventsCreated === 0`;
- `treasuryEventsCreated === 0`;
- `sourceRowsDeleted === 0`;
- `safeToWrite === false`;
- en cada snapshot, que no crea tesorería, caja ni fondeo y que no borra la fuente.

**La lógica no cambió.**

## 7. QA posterior a los fixes (local, sobre el árbol final)

| Verificación | Resultado |
|---|---|
| Suite `src/lib` | **174/174** (eran 166; +8 nuevas) |
| Suite `src/demo` | **77/77** (eran 72; +5 nuevas) |
| Suite total | **251/251** |
| `node --check` de los entrypoints listados en CI, más `FinanceEditor2027.js` | OK |
| Guardia de las 10 funciones (script de CI) | OK |
| Blobs de `CotizacionOperativa` / `permissions` | Sin cambios |
| Blob de `data_sanitize` | `df428be…`, igual al de `ci.yml` |
| SHA-256 de `calc.js` / `commercial_breakdown.js` | OK, sin cambios |
| Funciones API de primer nivel | **10** |
| SQL / DB-CI | Ningún archivo `sql/` cambió |
| CI push, CI PR, DB-CI en GitHub | **Pendiente:** se ejecuta al publicar la serie en `lp2027/dev-001` |
| Preview y Production | **Pendiente o no verificable aquí.** Production no se toca: no hay commits a `main` |

**Archivos que no se tocaron** (verificado con `git diff --name-only`): `calc.js`, `commercial_breakdown.js`, `permissions.js`, `api/*.js`, `sql/**`, PDFs, `Flujo.js`, fórmulas de IVA, capital, ROIC, utilidad y reconocimiento.

## 8. Publicación

Esta sesión de Claude **no tiene permiso de push** en `SantosBroking/LICITAPRO`: la app de GitHub de Claude no está instalada en la organización. La serie se entrega como `LP-2027-QA-02_serie.mbox` para aplicar sin cambios sobre `7aaa4c0`:

```bash
git checkout lp2027/dev-001
git pull --ff-only
test "$(git rev-parse HEAD)" = "7aaa4c0a3bb8bfe6f7d9598d0e370e19b0092b85"
git am LP-2027-QA-02_serie.mbox
node --test src/lib/*.test.js && node --test src/demo/*.test.js
git push origin lp2027/dev-001   # sin --force
```

Después hay que actualizar la descripción del PR #5 con el texto de §10 y reportar CI push, CI PR, DB-CI y el deployment del Preview.

## 9. Estados finales

| Hallazgo / decisión | Estado |
|---|---|
| H-01 | **CORREGIDO EN PREVIEW**, efectivo al publicar la serie |
| H-02 / QA-D5 | PENDIENTE DECISIÓN |
| H-03 / QA-D1 | PENDIENTE DECISIÓN |
| H-04 / QA-D2 | PENDIENTE DECISIÓN |
| H-05 / QA-D3 | **CERRADO** (documental) |
| H-06, H-07 / QA-D4 | PENDIENTE DECISIÓN |
| QA-D6 (definición de CxP) | PENDIENTE DECISIÓN |
| M1 / P-04 | **CORREGIDO EN PREVIEW** |
| M2, M3 / P-03 | **CORREGIDO EN PREVIEW** |
| Dry-run | **PASS reforzado** |

**El paquete NO está listo para Production.** Siguen pendientes: QA-D1, D2, D4, D5 y D6; el QA de interfaz en el Preview; P02-12; P02-16, y la persistencia financiera fuera de `projects.data`.

## 10. Texto propuesto para la descripción del PR #5

> **Estado (LP-2027-QA-02).** Head: `<SHA final tras push>`. PR permanece **DRAFT / OPEN / NOT MERGED. NO READY FOR PRODUCTION.**
> - H-01 corregido en Preview: `finance2027` se excluye **explícitamente** para usuarios sin acceso financiero (`data_sanitize.js`); paridad demo/servidor; ya no depende de coincidencia de patrón.
> - Negativos de caja e indirectos fuera del cálculo y rechazados en el campo (P-03).
> - Cuentas por pagar: "No disponible" ante ausencia de datos (P-04); definición sin cambio (QA-D6).
> - QA-D3 (fianzas) cerrado documentalmente.
> - Pendientes de decisión Santiago + Mau: QA-D1, QA-D2, QA-D4, QA-D5, QA-D6.
> - Sin cambios a `main`, Production, migraciones remotas, `calc.js`, IVA, `permissions.js`; 10 funciones API.
