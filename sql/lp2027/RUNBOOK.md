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

La reversión elimina solo objetos/columnas LP-2027. **No borra filas.** Las filas creadas mientras el esquema LP esté activo permanecerían con las columnas engine-v1 restantes; por eso una reversión productiva requiere evaluación previa y ventana de cambio.

## Criterios de aborto

Abortar antes de continuar si ocurre cualquiera:

- falta AUT-BACKUP/restauración verificada;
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
