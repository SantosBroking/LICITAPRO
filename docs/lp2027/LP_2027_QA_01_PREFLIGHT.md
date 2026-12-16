# LP-2027-QA-01 — Preflight QA y cierre de gates

| | |
|---|---|
| **Ejecutó** | Claude (LICITACIONES CORE) |
| **Fecha** | 16-dic-2026 |
| **Modo** | **Solo lectura.** Copia local de `lp2027/dev-001` en `7aaa4c0`. Las funciones reales del repo se corrieron en Node con datos sintéticos, incluido el manejador demo `handleDemoApiRequest` con un `localStorage` en memoria |
| **Cambios realizados** | **Ninguno.** Sin commits, sin push, sin PR, sin Vercel, sin Supabase, sin Drive |
| **Evidencia reproducible** | `LP-2027-QA-01_script_reproducible.mjs` (`node script.mjs <ruta_repo>`) y `LP-2027-QA-01_resultados.json` |
| **Destino del documento** | `docs/lp2027/LP_2027_QA_01_PREFLIGHT.md`. Incorporado al repo en LP-2027-QA-02, con autorización de Control Tower |
| **Actualización QA-02** | Los hallazgos originales se conservan sin cambios. Solo se actualizaron los estados que QA-02 cerró: H-01, M1/P-04, M2-M3/P-03 y H-05/QA-D3. Ver `LP_2027_QA_02_FIXES.md` |

---

## 1. Baseline

| Elemento | Esperado | Encontrado | Estado |
|---|---|---|---|
| `lp2027/dev-001` | `7aaa4c0…` | `7aaa4c0a3bb8bfe6f7d9598d0e370e19b0092b85` | ✅ |
| `refs/pull/5/head` | `7aaa4c0…` | Igual | ✅ |
| `main` | `f163c41…` | `f163c41821d88aae2ea417dc76fddcd27fbeeeda` | ✅ |
| Funciones API de primer nivel | 10 | 10. Las 10 tienen la guardia `VERCEL_ENV !== 'production'` | ✅ |
| Blobs protegidos (`CotizacionOperativa`, `data_sanitize`, `permissions`) y SHA-256 de `calc.js` / `commercial_breakdown.js` | Iguales a los fijados en CI | Iguales | ✅ |
| Pruebas de CI, ejecutadas localmente | Verde | `src/lib` 166/166 · `src/demo` 72/72 | ✅ (local) |
| PR #5: draft / open / unmerged | — | **Draft, abierto, sin merge** (página del PR en GitHub, 16-dic). Observación: la descripción del PR está desactualizada; dice head `865bff0` | ✅ |
| CI push, CI PR, DB-CI | — | Isolated preview CI **#368** (push `7aaa4c0`) ✅ · CI PR **#369** ✅ · DB CI **#135** ✅. Fuente: GitHub Actions, rama `lp2027/dev-001` | ✅ |
| Deployment del Preview y de Production | — | **NO VERIFICADO**: el Preview tiene Vercel Deployment Protection y pide iniciar sesión en Vercel; el navegador integrado no tiene sesión de Vercel. Evidencia indirecta: `main` sigue en `f163c41` | ⛔ BLOCKED |

No hay discrepancias en Git. PR y CI se verificaron en GitHub con el navegador integrado. Solo queda BLOCKED lo que requiere sesión en Vercel.

## 2. Matriz

| ID | Escenario | Resultado | Evidencia | Severidad | Fix aplicado | Gate |
|---|---|---|---|---|---|---|
| QA01-H01a | Empleado A (Eduardo) en el Preview recibe `finance2027` | **FAIL** → **CORREGIDO EN PREVIEW (QA-02)** | `resultados.json → H01_demo_empleado`; `src/demo/finance_sanitize_qa02.test.js` | **Bloqueante** (cerrado en Preview) | Sí: QA-02 P-01a + P-01b | `data_sanitize.js` / `demo/api.js` |
| QA01-H01b | Empleado A en el servidor productivo (composición de `get-workspace-data.js:151`) | PASS, por coincidencia | `H01_server_empleado` | — | — | — |
| QA01-H01c | Misma prueba con la llave renombrada (`money2027`) | **FAIL** → **CORREGIDO para `finance2027` (QA-02)**: exclusión explícita, ya no depende del patrón | `H01_server_llave_renombrada` | Alta (latente) | Sí: QA-02 P-01b | `data_sanitize.js` |
| QA01-H01d | Un empleado intenta escribir `finance2027` | PASS: se ignora y el original queda intacto | `H01_escritura_empleado` | — | — | — |
| QA01-H02 | Usuarios B y C (`economics_read` / `_write`) | **REQUIERE DECISIÓN**: contrato anticipado, sin fuente real del permiso | §3.2 | Alta | No | QA-D5 |
| QA01-H02-Mau | Mau, solo lectura (especificación §21.18) | **FAIL NO BLOQUEANTE**: en el Preview Mau es `admin` (lectura y escritura) | `demo/profiles.js` | Media | No | QA-D5 |
| QA01-D | Admin conserva funcionalidad completa | PASS | `H02_usuario_D` | — | — | — |
| QA01-H03 | Inventario histórico | **CONFIRMADO → REQUIERE VALIDACIÓN** | §4 | Alta (financiera) | No | QA-D1 |
| QA01-H04 | Utilidad real en curso | **CONFIRMADO → REQUIERE VALIDACIÓN** | §5 | Alta (financiera) | No | QA-D2 |
| QA01-H05 | Momento de reconocimiento de fianzas | **Documentación desactualizada** → **CERRADO (QA-02)** | §6 | Baja | Sí: cuestionario, decisión 10 actualizada | — |
| QA01-H06 | ROIC anualizado en periodos cortos | **CONFIRMADO → REQUIERE VALIDACIÓN** | §7 | Media | No | QA-D4 |
| QA01-H07 | **Nuevo:** el ROIC simple no está disponible en proyectos rentables terminados | **CONFIRMADO → REQUIERE VALIDACIÓN** | §7 | Alta (financiera) | No | QA-D4 |
| QA01-M1 | Dato vacío vs. cero en Cuentas por pagar | **FAIL NO BLOQUEANTE**: sin datos muestra $0 → **CORREGIDO EN PREVIEW (QA-02)** | `vacio.cxp = 0`; `src/lib/economics_qa02.test.js` | Media | Sí: QA-02 P-04 | Regla económica |
| QA01-M2 | Negativos en caja e indirectos | **FAIL NO BLOQUEANTE** → **CORREGIDO EN PREVIEW (QA-02)**: se guardaban y contaminan los cálculos. El input usa `min=0`, pero el navegador no bloquea escribir `-` (falta verificarlo en la interfaz) | §8 | Media | Sí: QA-02 P-03 | Regla económica |
| QA01-M3 | Negativos en inventario, desembolsos, retornos, fianzas y costo financiero | PASS parcial → **CORREGIDO EN PREVIEW (QA-02)**: se ignoran en el cálculo (cuentan como 0), pero **se guardan**; solo aparece un aviso | §8 | Baja | Sí: QA-02 P-03 (rechazo en campo) | — |
| QA01-M4 | `localStorage` | Documentado | §8 | Informativa | — | — |
| QA01-DRY | `finance_migration2027.js` es puro y no escribe | PASS → **PASS reforzado (QA-02)** | §8; `finance_migration2027.test.js` | — | Aserciones agregadas | — |
| QA01-T | Brechas en las pruebas automáticas | **FAIL NO BLOQUEANTE** | §8 | Media | No (propuesto) | — |
| QA01-ACU | QA acumulativo de interfaz: cotización, emisión, PDF, V1/V2/V3, expediente, rutas, deep-links | **NOT RUN**: sin acceso al Preview ni al CDN | §9 | — | — | Ejecutor con Preview |

## 3. Seguridad — H-01 / H-02

### 3.1 H-01: confirmado. FAIL BLOQUEANTE para el Preview y gate abierto para producción

1. **Reproducción** (script, sección H-01):
   1. `resetDemoData()`.
   2. Perfil Santiago (admin) → `/api/save-project` con `entity:'project'` y un `finance2027` sintético.
   3. Perfil Eduardo → `/api/get-workspace-data`.
2. **Responsables:**
   - `src/lib/data_sanitize.js → sanitizeProjectForRole` copia todo con `...project` y solo borra `flujo` y `ocCondiciones`; **`finance2027` no está en la lista**.
   - `src/demo/api.js:169 → workspaceData()` aplica solo `sanitizeProjectsForRole`, **sin** la segunda capa `removeSensitiveKeysDeep`.
3. **Qué le llega al empleado:** el objeto `finance2027` completo, es decir:
   - `cashEvents`: cobros y pagos estimados y reales, con fechas;
   - `funding`: fuente, principal, tasa y costo financiero real;
   - `returnEvents`, `bondEvents` e `intercompany`;
   - `indirectCosts`, `contractValue` y `offerValue`.

   Con eso, el cliente puede recalcular utilidad real, capital y ROIC: `getProjectEconomics2027` produce las mismas cifras que ve un admin en cuanto el usuario tiene permiso.
4. **Impacto en el Preview:** cualquier perfil empleado ve en el estado y el payload toda la captura financiera que hizo un admin. La interfaz no muestra la sección Economía (`project_sections2027.js:25` exige `admin`). **Ocultar la sección no es seguridad.**
5. **Impacto en producción** (si se integrara tal cual):
   - el servidor elimina la llave **solo porque** el patrón genérico `/financ/i` coincide con el nombre;
   - con otro nombre (por ejemplo `money2027` o `economics`) se filtra todo (QA01-H01c);
   - además, si `finance2027` llega a persistir, vivirá dentro de `projects.data`, donde la RLS no distingue campos.
6. **Diferencia entre demo y servidor:**

   | Entorno | Capas de sanitización |
   |---|---|
   | Servidor | explícita + segunda capa por patrón |
   | Demo | solo explícita |

   La paridad que exige el aislamiento del Preview está rota.
7. **Pruebas automatizables propuestas:**
   - `demo/api.test.js`: sembrar `finance2027` como admin y verificar, con el perfil de Eduardo, que el payload no contiene `finance2027`, `cashEvents`, `funding`, `returnEvents`, `bondEvents` ni `intercompany`.
   - `data_sanitize.test.js`: `sanitizeProjectForRole` elimina `finance2027` **sin depender** de `removeSensitiveKeysDeep`.
   - Prueba de paridad: la salida demo de un empleado es igual a la composición del servidor.
8. **Patch mínimo propuesto (NO aplicado):**
   - **P-01a**, en `src/demo/api.js` (no protegido). Aplicar la misma segunda capa que el servidor a proyectos, vehículos y empresas de no admin:

     ```js
     projects:admin?projects:sanitizeProjectsForRole(projects,user).map(p=>removeSensitiveKeysDeep(p,user)),
     ```

   - **P-01b**, en `src/lib/data_sanitize.js` (**protegido**). Exclusión explícita en `sanitizeProjectForRole` para no admin:

     ```js
     delete limpio.finance2027;
     ```

     Implica actualizar el blob fijado en `ci.yml` (`git hash-object src/lib/data_sanitize.js`).
9. **Archivos que tocaría:**
   - `src/demo/api.js`;
   - `src/lib/data_sanitize.js`;
   - `.github/workflows/ci.yml` (hash del blob);
   - `src/demo/api.test.js`;
   - una prueba de sanitización.
10. **Requiere `data_sanitize.js`: SÍ** para cerrar el gate productivo. **`permissions.js`: NO. API: NO**; las 10 funciones no cambian.

    P-01a por sí solo cierra la fuga en el Preview sin tocar archivos protegidos. Aun así, se entrega solo como propuesta, como pide QA-01 §2.

### 3.2 H-02: modelo de permisos

| Usuario | `canRead` / `canWrite` | Sección Economía | Payload demo | Coherencia |
|---|---|---|---|---|
| A: empleado | false / false | Oculta | **Recibe `finance2027`** (H-01) | ❌ |
| B: empleado + `economics_read` | **true** / false | Oculta (la sección decide por rol, no por permiso) | Recibe `finance2027` (H-01) y el cliente calcula todo | ❌ |
| C: empleado + `economics_write` | **true / true** | Oculta. `FinanceEditor2027` se habilitaría si se montara | Igual que B | ❌ |
| D: admin | true / true | Visible | Completo | ✅ |

**Documentación técnica del permiso (para QA-D5):**

- **Quién lo asigna hoy:** nadie. No hay interfaz, endpoint ni script que escriba `economics_read` / `economics_write`.
- **Dónde se guarda:** en ningún lado.
  - Producción lee `user_profiles` con `select('name, email, role, active')` (`supabase.js:48`).
  - El servidor construye `appUser = { role }` (`get-workspace-data.js:52`).
  - Los perfiles demo tampoco tienen `permissions`.
- **Dónde se valida:** solo en el cliente, en `financial_rules2027.js:48-52`. El servidor decide únicamente por `getPermissions(user).verCostosInternos`, es decir, por rol `admin`.
- **¿Existe en la práctica?** **No.** Es un contrato anticipado de la decisión 21 (Mau con acceso diferenciado), y es incoherente en tres capas:
  - la interfaz decide por rol;
  - la función decide por permiso;
  - el servidor decide por rol.
- **Patch:** no se propone hasta que se resuelva QA-D5. Cualquier implementación toca `permissions.js`, el esquema de `user_profiles` (migración) y el servidor: todo gate.

## 4. H-03 — Inventario histórico: confirmado

Las cifras están en subtotal sin IVA. "Ingreso real" se muestra con IVA en la interfaz.

| Caso | Utilidad real | Margen | Capital invertido | ROIC simple | ROIC anualizado | Esperado (cálculo independiente) |
|---|---|---|---|---|---|---|
| 1. Inventario previo $600k, sin OC; cobro $1M | **$1,000,000** | **100%** | −$400,000 | No disponible | **1,962%** | Si el inventario es costo del proyecto: utilidad $400k y margen 40%. **No coincide** |
| 2. Lo mismo + pago real de $600k del mismo inventario | $1,000,000 | 100% | **$200,000** | **500%** | 981% | Capital sin doble conteo: −$400k. **Doble conteo confirmado** |
| 3. OC $600k sin inventario; pago $600k; cobro $1M | $400,000 | 40% | −$400,000 | No disponible | 785% | $400k / 40%. **Coincide** |

`inventoryHistoricalCost` entra al capital (`finance_model2027.js:121`) y **no** a la utilidad real (`economics2027.js:83`). El análisis de QA-00 queda confirmado.

## 5. H-04 — Utilidad real en curso: confirmado

| Caso | Utilidad real que se muestra | Margen | Lectura engañosa posible |
|---|---|---|---|
| 1. OC $800k, sin cobro | **−$800,000** | No disponible | "Proyecto en pérdida" cuando solo está en ejecución |
| 2. Cobro parcial $300k | −$500,000 | **−166.7%** | Pérdida severa que no existe |
| 3. Cobro total $1M | $200,000 | 20% | Correcto |
| 4. Indirectos y fianza, sin ingreso | −$62,000 | No disponible | Pérdida en un proyecto todavía sin facturar |
| 5. Cobro $1M sin OC capturadas | **$1,000,000** | **100%** | **Sobrestimación** por costos aún no capturados |
| 6. Terminado: OC $800k, indirectos $30k, fianza $12k, cobro $1M | $158,000 | 15.8% | Correcto. Coincide con el cálculo independiente |

**Etiqueta actual:** "Ingreso real por cobro + intercompañía ingreso − OC − …". No hay ningún rótulo de "parcial" o "en curso".

## 6. H-05 — Fianzas: documentación desactualizada

La subdecisión sí se cerró. Evidencia en el repo:

- **`docs/lp2027/P03_06_VALIDACION_MAU.md` §10.** "Decisión Santiago: costo del proyecto, reconocido **completo al contratar/emitir**". Mau: **VALIDO**. Commits `756dc68` / `db59850`, 15-dic-2026.
- **`docs/lp2027/P03_06_ESPECIFICACION_TECNICA.md` §8.** "Reconocimiento: completo al contratar/emitir la fianza. No prorratear". Además, en §21 punto 6: "fianza entra completa al contratar".
- **El texto viejo sigue en `CUESTIONARIO_FINANCIERO.md`, decisión 10.** Dice "Pendiente únicamente definir el momento… no se implementa todavía el timing".

**Clasificación:** documentación desactualizada. **No hay cambio de fórmula.**

**Actualización documental propuesta para la decisión 10:**
> "Subdecisión cerrada — Santiago: reconocimiento completo al contratar/emitir; no prorratear. Validado por Mau (P03_06_VALIDACION_MAU.md §10)."

Nota de procedencia: la evidencia es un documento del repo que declara la aprobación. **QA-D3** queda solo como confirmación de una línea.

## 7. H-06 / H-07 — ROIC

### H-06: periodos cortos

Datos: utilidad $100k, capital sostenido de $1M y cobro al final del periodo.

| Periodo | Capital promedio | ROIC simple | ROIC anualizado |
|---|---|---|---|
| 1 día | $1,000,000 | 11.1% | **3,650%** |
| 5 días | $1,000,000 | 11.1% | **730%** |
| 30 días | $1,000,000 | 11.1% | 121.7% |
| 365 días | $1,000,000 | 11.1% | 10.0% |

- **La fórmula es consistente** con lo aprobado (utilidad real anualizada / capital promedio) y aritméticamente correcta.
- **Puede ser materialmente engañosa** en periodos cortos.
- **Hay una inconsistencia de base:**
  - el ROIC simple usa el saldo final de capital ($900k);
  - el anualizado usa el promedio ($1M).

### H-07: hallazgo nuevo

**Capital invertido = pagos reales − cobros reales + inventario + otros**, tal como se aprobó. Es un saldo a la fecha. En un proyecto rentable ya cobrado, **siempre termina en negativo**, porque se cobró más de lo que se pagó.

**Consecuencias:**
- El gate deja el **ROIC simple en "No disponible" justo cuando el proyecto termina** (H-04, caso 6: capital −$200k).
- El ROIC anualizado sí se muestra (80.1%), porque usa el capital promedio.
- El escenario del handoff "Proyecto financieramente completo: validar ROIC" **no puede pasar** con la regla actual.

## 8. QA menor, dry-run y pruebas

**Dato vacío vs. cero**

- Un proyecto sin datos muestra todo "No disponible" **excepto Cuentas por pagar = $0** (`economics2027.js`: `cuentas_por_pagar` no tiene gate).
- Un pago real de $0 muestra capital $0, que es correcto.
- Observación: CxP se define como "pagos estimados − pagos reales". Las OC no pagadas no cuentan como CxP, y esa definición **no aparece entre las reglas aprobadas** (QA-D6).

**Negativos**

- `validateFinance2027` sí detecta los negativos, pero `FinanceEditor2027` **guarda en cada cambio** y solo muestra un aviso: no hay rechazo.
- Inventario, desembolsos, retornos, fianzas y costo financiero se tratan como 0 en el cálculo: **no contaminan**.
- **Caja (`realSubtotal`) e indirectos sí contaminan**, porque se leen con `n()` y no con `nonneg()`. Con un pago de −$1,000 y un cobro de −$500 resultan:
  - capital: −$500;
  - capital promedio: −$1,037.5;
  - CxP: **$1,000**.
- La prueba existente ("importes negativos se rechazan…") no cubre caja ni indirectos.

**`localStorage`** (`src/demo/client.js`)

- **Por navegador y por origen.** Clave `lp_demo_v1`. La URL de rama del Preview y cada URL de deployment son **orígenes distintos**, así que no comparten datos.
- **Por dispositivo.** **No hay sincronización** entre iPhone y escritorio.
- **Qué sobrevive a un cambio de versión de fixtures** (`DEMO_STATE_VERSION = 10`):
  - las cotizaciones independientes y las versiones congeladas que no son fixtures;
  - la cotización vinculada a un proyecto fixture;
  - el perfil activo.
- **Qué se pierde en ese cambio:** todo lo demás, incluidos `finance2027`, vínculos y requisitos del expediente, movimientos de inventario y OC capturadas.
- **JSON corrupto:** se borra la clave y se pierde todo.

**Dry-run (`finance_migration2027.js`)** — PASS

- No tiene imports ni rutas de escritura y nadie lo importa fuera de sus pruebas.
- `createsCashEvents`, `createsFundingEvents` y `deletesSource` están fijos en `false`, y `safeToWrite: false`.
- Brecha menor: las pruebas no afirman `cashEventsCreated` ni `fundingEventsCreated`.

**Brechas en las pruebas que explican por qué CI está en verde con H-01:**

1. `demo/api.test.js` "empleado recibe workspace sanitizado" corre sobre fixtures **sin** `finance2027`.
2. La prueba de negativos no incluye `cashEvents` ni `indirectCosts`.
3. No hay prueba de paridad entre demo y servidor.

**Patches propuestos, NO aplicados** (tocan reglas económicas o requieren autorización):

| Patch | Archivo | Cambio |
|---|---|---|
| P-03 | `finance_model2027.js` | `nonneg` para `realSubtotal`, `estimatedSubtotal` e `indirectCosts.subtotal` |
| P-03 | `FinanceEditor2027` | No persistir mientras `validation.ok === false` |
| P-04 | `economics2027.js` | `cuentas_por_pagar` = "No disponible" si no hay pagos estimados ni reales |

## 9. QA acumulativo después de los gates

**Ejecutado** (automatizado, local): 238/238 pruebas. Cubren:
- expediente: localizado ≠ validado, vencido con vigencia, 1 fuente con 5 VIN, Drive inaccesible, `.key` bloqueado, empleado sin categorías estratégicas;
- versiones congeladas inmutables;
- DF-001;
- IVA y facturero;
- bloqueo de `googleapis.com`.

**NOT RUN**, porque el Preview pide iniciar sesión en Vercel (Deployment Protection):
- recorrido de interfaz de cotización (partidas, equipo, servicios, modo de precio, techo, oferta automática);
- emisión con preflight y PDF de un solo bloque Subtotal / IVA / Total;
- PDF congelado de V1/V2/V3;
- rutas y deep-links por rol;
- iPhone.

**Asignación:** Claude puede ejecutarlo en el navegador integrado en cuanto Santiago inicie sesión en Vercel ahí. Si no, el ejecutor con acceso al Preview.

**Pendiente de autorización:** subir este documento a `docs/lp2027/` (commit solo documental) y aplicar P-01a / P-03 / P-04.

## 10. Clasificación

- **HECHO CONFIRMADO:**
  - baseline Git;
  - 10 funciones;
  - hashes protegidos;
  - 238/238 pruebas;
  - dry-run puro;
  - un empleado no escribe `finance2027`;
  - fórmulas de capital, facturero e IVA en OC conformes a lo aprobado;
  - subdecisión de fianzas cerrada en la documentación de Mau.
- **FAIL BLOQUEANTE:** H-01a (fuga de `finance2027` al empleado en el Preview).
- **FAIL NO BLOQUEANTE:**
  - H-01c (protección del servidor por coincidencia);
  - Mau como admin frente a "solo lectura";
  - CxP en $0 sin datos;
  - negativos en caja e indirectos;
  - brechas de pruebas.
- **REQUIERE VALIDACIÓN SANTIAGO + MAU:** QA-D1, QA-D2, QA-D4 (incluye H-07), QA-D5 y QA-D6. QA-D3 es solo confirmación.
- **CORREGIDO EN PREVIEW:** en QA-01 no hubo correcciones (sin autorización de escritura). **Actualización QA-02:** H-01 (P-01a + P-01b), M1 (P-04), M2/M3 (P-03), H-05/QA-D3 (documental) y dry-run reforzado.
- **PENDIENTE PRODUCTIVO:**
  - cierre explícito de H-01 en `data_sanitize.js`;
  - persistencia financiera fuera de `projects.data`;
  - P02-12;
  - P02-16.

## 11. Tarjetas de decisión

**QA-D1 — Inventario histórico · REQUIERE VALIDACIÓN SANTIAGO + MAU**
- **Hecho:** el inventario asignado suma al capital, pero no se resta de la utilidad. El caso 1 muestra utilidad de $1M y margen de 100%, cuando el esperado es $400k y 40%. Si el mismo inventario se registra además como pago real, el capital se cuenta dos veces.
- **Preguntas:**
  - ¿El costo histórico del inventario asignado es costo del proyecto en la utilidad real?
  - ¿Cómo se evita el doble conteo entre inventario y pago?
- **Opciones:**
  - incluirlo en el costo real y excluir del capital los pagos ya contenidos en el inventario;
  - solo capital, como hoy;
  - otra.

**QA-D2 — Utilidad real en curso · REQUIERE VALIDACIÓN SANTIAGO + MAU**
- **Hecho:** a mitad del proyecto, la utilidad se muestra muy negativa (OC sin cobro) o sobrestimada (cobro sin OC capturadas), sin rótulo.
- **Opciones, sin elegir:**
  - **A.** mostrar el resultado actual sin cambio;
  - **B.** rotularlo "Utilidad real parcial / en curso" mientras el proyecto no esté cerrado;
  - **C.** ocultar el indicador hasta que se cumpla una condición que ustedes definan (por ejemplo, proyecto cerrado o cobro total).

**QA-D3 — Momento de reconocimiento de fianzas · CERRADO documentalmente (QA-02)**
- **Hecho:** cerrado en `P03_06_VALIDACION_MAU.md` §10, "completo al contratar/emitir; no prorratear", Mau VALIDO.
- **Pendiente:** confirmar con una línea y autorizar la actualización del cuestionario.

**QA-D4 — ROIC · REQUIERE VALIDACIÓN SANTIAGO + MAU**
- **Hechos:**
  - el anualizado llega a 3,650% con 1 día;
  - el ROIC simple usa el saldo final y el anualizado el promedio;
  - **con la fórmula aprobada, el ROIC simple nunca está disponible en un proyecto rentable terminado** (H-07).
- **Preguntas:**
  - ¿Qué capital usa el ROIC simple: saldo a la fecha, promedio o máximo invertido?
  - ¿Se requiere un periodo mínimo para el anualizado? El valor lo deciden ustedes.

**QA-D5 — Permisos `economics_read` / `economics_write` · REQUIERE VALIDACIÓN SANTIAGO + MAU**
- **Hecho técnico:** el permiso no existe. Nadie lo asigna, no se guarda en ningún lado y solo se valida en el cliente; el servidor decide por rol. En el Preview, Mau es admin, con lectura y escritura.
- **Preguntas:**
  - ¿Cuál es el rol real de Mau en producción?
  - ¿Quién administra estos permisos?
  - ¿Se agregan a `user_profiles` y a `permissions.js`, que son gates protegidos y requieren migración?

**QA-D6 — Definición de Cuentas por pagar · REQUIERE VALIDACIÓN (adicional)**
- **Hecho:** hoy CxP = pagos estimados − pagos reales. Las OC emitidas y no pagadas no cuentan.
- **Pregunta:** ¿CxP debe partir de las OC (costo reconocido) o de los pagos estimados?

## 12. Return

| # | Elemento | Valor |
|---|---|---|
| 1 | Head inicial | `7aaa4c0a3bb8bfe6f7d9598d0e370e19b0092b85` |
| 2 | Head final | `7aaa4c0…` (sin cambios) |
| 3 | Commits creados | 0 |
| 4–6 | CI push, CI PR, DB-CI | #368 ✅ · #369 ✅ · DB CI #135 ✅ (GitHub Actions). Localmente: 238/238 PASS y hashes OK |
| 7 | Preview deployment | NO VERIFICADO: requiere sesión de Vercel (Deployment Protection) |
| 8 | PR #5 | Draft / Open / Not merged ✅. Head `7aaa4c0`; la descripción dice `865bff0` (desactualizada) |
| 9 | main | `f163c41`, sin cambios ✅ |
| 10 | Production deployment | NO VERIFICADO: requiere sesión de Vercel. Evidencia indirecta: `main` sin cambios |
| 11 | Funciones API de primer nivel | 10 ✅ |
| 12 | Tabla PASS / FAIL | §2 |
| 13 | Bloqueantes | **H-01a**. Gate productivo abierto hasta un cierre explícito en `data_sanitize.js` |
| 14 | Tarjetas | QA-D1 a QA-D6 (§11) |
| 15 | Siguiente acción | 1. Santiago autoriza P-01a + P-01b + pruebas (H-01). 2. Santiago y Mau responden QA-D1, D2, D4, D5 y D6, y confirman D3. 3. El ejecutor con acceso a GitHub y Vercel verifica los puntos BLOCKED y corre la parte de interfaz del QA acumulativo |

**H-01 está confirmado. El paquete NO puede declararse listo para integración productiva hasta cerrar ese gate de forma explícita.**
