# LP-2027-REL-01 — Prueba de compatibilidad con datos reales

Fecha: 17-dic-2026. Alcance: **solo lectura**.

## Export temporal

Se consultaron exclusivamente:
- `projects.data`: 35 registros;
- `vehicles.data`: 46 registros;
- `companies.data`: 6 registros;
- `user_profiles`: 3 registros, limitados a `id` y `role`.

El export se mantuvo en `/tmp/rel01-realdata`, fuera del repositorio. No se subió a Git, CI, artefactos ni al chat. Fue eliminado al terminar la prueba.

## Funciones ejecutadas

Sobre los 35 proyectos se ejercitaron:
- `computeDocumentHealth`;
- `buildProjectDossier2027` (nombre real en código de la función de expediente solicitada por la misión);
- `buildProjectOverviewBasic2027`;
- `buildProjectOverview2027`, admin y empleado;
- `getProjectEconomics2027`, admin y empleado;
- `sanitizeProjectForRole`;
- `removeSensitiveKeysDeep`.

Además:
- filtros y conteos de navegación por sociedad;
- `getDashboardMetrics`;
- `buildAttention2027`, admin y empleado.

## Resultado agregado

| Verificación | Resultado |
|---|---:|
| Excepciones | 0 |
| Valores visibles `NaN` / `undefined` | 0 |
| Proyectos con `status` no reconocido | 0 |
| Campos top-level legacy inesperados | 0 |
| Proyectos cuyo payload saneado de empleado conserva llaves financieras | 0 |

Conteos de navegación después de la corrección determinista de alias legacy:
- Global: 35 proyectos / 46 vehículos;
- BROKING: 20 proyectos / 45 vehículos;
- SATHRI: 7 proyectos / 1 vehículo;
- Sin clasificar: 8 proyectos / 0 vehículos.

## Defecto determinista corregido

La navegación 2027 solo reconocía el literal `BROKING`. Los registros históricos usan también el nombre completo de BROKING, por lo que antes de la corrección esos registros quedaban en `Sin clasificar`.

Se corrigió únicamente `projectSociety()` para normalizar el alias histórico de BROKING. No se modificó ningún registro de producción.

## Integridad

- SQL ejecutado contra producción durante esta prueba: **SELECT únicamente**.
- INSERT productivos: **0**.
- UPDATE productivos: **0**.
- DELETE productivos: **0**.
- Migraciones remotas: **0**.
- Export bruto temporal: **ELIMINADO**.
