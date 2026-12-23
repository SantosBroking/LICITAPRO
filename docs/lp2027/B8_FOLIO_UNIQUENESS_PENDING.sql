-- RELEASE GATE: execute only after backup, isolated testing and production authorization.
-- Does not assign or modify historical folios. Blank/missing folios remain allowed.
BEGIN;
CREATE UNIQUE INDEX projects_workspace_folio_unique_v2
ON public.projects (user_id, (btrim(data->>'folioProyecto')))
WHERE nullif(btrim(data->>'folioProyecto'),'') IS NOT NULL;
COMMIT;
-- Rollback, if authorized: DROP INDEX public.projects_workspace_folio_unique_v2;
