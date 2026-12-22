# LP-2027-DEV-003D — RUNBOOK de aplicación futura

> **PROPUESTA — no aplicable sin decisión de Santiago.**
>
> Este runbook NO fue ejecutado. DEV-003D prepara y prueba SQL únicamente contra Postgres efímero.

## Arquitectura propuesta

Se usa la opción recomendada en el RETURN de DEV-003B, todavía no aprobada explícitamente:

- **núcleo relacional:** extender `quote`, `quote_version` y `quote_version_calculation`;
- **borrador:** el JSON legacy sigue siendo autoridad (DF-005);
- **artefacto HTML/PDF:** fuera de Postgres; `quote_version` guarda `pdf_html_ref` + SHA-256;
- **→ DECISIÓN:** Storage o Drive para el HTML congelado.

Las filas históricas se conservan. La migración añade `origin='engine_v1'` por defecto; los adaptadores LP-2027 deben escribir explícitamente `origin='lp2027'`. No se borra ni reinterpreta ninguna fila existente.

## Prerrequisitos obligatorios

1. **AUT-BACKUP:** respaldo lógico verificado de la base y prueba de restauración completada. El plan Free no ofrece respaldo/PITR utilizable como sustituto.
2. Registro real de autorizadores aprobado: email + facultad.
3. Decisión de Santiago sobre Storage vs Drive para HTML/PDF.
4. Autorización expresa de la migración.
5. Autorización expresa de la integración productiva.
6. Ventana de cambio con responsable y criterio de aborto definidos.

## Orden futuro de aplicación

1. Confirmar HEAD/commit autorizado.
2. Ejecutar respaldo lógico y restaurarlo en entorno separado; documentar resultado.
3. Ejecutar `000_baseline_schema.sql` **solo en CI**, nunca en producción.
4. En producción aplicar, en una ventana controlada:
   - `001_commercial_identity_up.sql`
   - `002_quote_versions_up.sql`
   - `003_df001_inbox_up.sql`
5. Cargar `lp_authorizers` únicamente por SQL/admin operativo autorizado; la app no escribe esa tabla.
6. Mantener `LP2027_COMMERCIAL_PERSISTENCE=false`.
7. Verificar antes de activar cualquier adaptador.

## Gate 007 — permisos de Economía (QA-04A / R-01) — BLOQUEANTE DE PRODUCTION

El código de `lp2027/dev-001` desde QA-04 **consulta** `user_profiles.economics_read` y `user_profiles.economics_write` en:

- `src/lib/supabase.js` (`buildAppUser`, login de todos los usuarios);
- `api/get-workspace-data.js` (perfil del solicitante);
- `api/admin-users.js` (listado y validación de cambios de usuarios);
- `api/save-project.js` (B3: verificar Economía antes de aceptar cambios y filtrar la respuesta).

Si ese código llega a Production **antes** de que existan las columnas, PostgREST rechaza la consulta: **nadie puede iniciar sesión**, `get-workspace-data` responde 403 a todos y la gestión de usuarios falla. No se implementa fallback de esquema (decisión QA-04A).

Orden obligatorio, en la misma ventana autorizada:

1. Aplicar `007_economics_permissions_up.sql` (aditiva, columnas nullable; NULL conserva el comportamiento por rol).
2. Ejecutar `verify_007_preflight.sql` con `psql -v ON_ERROR_STOP=1`. Debe terminar con `GATE 007 CUMPLIDO`. Si falla: **abortar, no desplegar**.
3. Solo después, permitir el deploy del código que depende de esas columnas.

DB-CI prueba ambos sentidos del gate: `verify_007_preflight.sql` pasa con la 007 aplicada y **falla** sobre el esquema revertido.

**Rollback futuro:** si hay que revertir, se revierte **primero la aplicación** (redeploy del commit anterior). **No** se ejecuta automáticamente `007_economics_permissions_down.sql`: las columnas son aditivas/nullable y el código anterior las ignora; bajarlas con código dependiente aún desplegado repetiría la caída del login. `007_down` solo se considera después, con evaluación y autorización separadas.

## Verificación posterior

- conteos de `quote` y `quote_version`: ninguna fila histórica desapareció;
- filas históricas con `origin='engine_v1'`;
- `quote_uid` único cuando no es NULL;
- RLS: empleado devuelve 0 filas y no puede insertar/escribir;
- admin solo ve/escribe `origin='lp2027'`;
- UPDATE/DELETE de versión LP falla;
- `lp_freeze_quote_version` crea números consecutivos bajo concurrencia;
- DF-001 no acepta duplicados por tipo/quoteUid/version/assigned_to;
- ítems DF-001 finales no admiten mutación de decisión;
- `backfill_dry_run.sql` produce únicamente conteos.

## Reversión

Aplicar en orden inverso:

1. `003_df001_inbox_down.sql`
2. `002_quote_versions_down.sql`
3. `001_commercial_identity_down.sql`

La reversión de 001–003 elimina solo objetos/columnas LP-2027. Para 007 ver *Gate 007*: no se ejecuta `007_down` automáticamente en un rollback. **No borra filas.** Las filas creadas mientras el esquema LP esté activo permanecerían con las columnas engine-v1 restantes; por eso una reversión productiva requiere evaluación previa y ventana de cambio.

## Criterios de aborto

Abortar antes de continuar si ocurre cualquiera:

- falta AUT-BACKUP/restauración verificada;
- `verify_007_preflight.sql` no termina en `GATE 007 CUMPLIDO` antes de desplegar código dependiente de 007;
- conteos históricos cambian de forma no explicada;
- falla RLS empleado/admin;
- falla cualquier hash/aislamiento del repositorio;
- numeración concurrente produce duplicado/hueco inesperado;
- una versión congelada admite UPDATE/DELETE sin mantenimiento;
- se requiere almacenar HTML en Postgres;
- se necesita reinterpretar o borrar las 3 versiones engine_v1 existentes.

## Autorización

- Aplicación de migraciones: **Santiago — autorización expresa pendiente**.
- Administración de `lp_authorizers`: **→ DECISIÓN**.
- Storage/Drive: **→ DECISIÓN**.
- Activación de persistencia productiva: **Santiago — autorización expresa pendiente**.
