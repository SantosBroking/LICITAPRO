# LP-2027 — REL-02 / RUNBOOK VERCEL

Estado: PREPARADO. NO autoriza publicación, merge, migración ni cambios productivos.

## 0. Baseline
- Rama de preparación: `lp2027/dev-001`.
- PR #5: DRAFT / OPEN / NOT MERGED hasta autorización REL-02.
- Production Vercel actual: `dpl_k6NS1TMvj9dfxtqrXHidoEcgJj3a`.
- Main/Production SHA actual: `f163c41821d88aae2ea417dc76fddcd27fbeeeda`.
- Proyecto Vercel: `prj_W972eUFf99IaaLftDMruzVBnUoAa`.
- Equipo Vercel: `team_nbB1TEFMAnlX0klYREcK2Y1t`.
- Plan actual: Hobby.
- Exactamente 10 APIs top-level.
- Cron existente: `/api/monthly-email` con `0 15 1 * *`.
- REL-01 y REL-01B permanecen cerradas.

## 1. Gates antes de REL-02
- GitHub privado.
- GitHub Actions con presupuesto duro que impida sobrecargos; activar alertas de uso incluido.
- CI push, CI PR y DB-CI verdes sobre el head exacto.
- Preview Vercel READY sobre el head exacto.
- Benchmark aislado de los 10 handlers Vercel: 100/100 ejecuciones por ruta, sin servicios reales.
- Cron aislado: exactamente un envío simulado y cero correos reales.
- AUT-BACKUP completo y restauración verificada.
- Resolver compatibilidad contractual del plan Vercel con uso comercial antes de Production.

Si cualquiera falla: ABORTAR.

## 2. AUT-BACKUP
Inmediatamente antes de cualquier cambio productivo:
1. dump lógico completo de PostgreSQL fuera del repositorio;
2. SHA-256 del dump;
3. copia de todos los objetos de Supabase Storage preservando rutas;
4. manifiesto con hashes de objetos;
5. restaurar el dump en PostgreSQL efímero;
6. comparar conteos por tabla;
7. verificar restauración/hash de Storage.

Sin backup + hashes + restore probado: ABORTAR.

## 3. Gate 007
Orden obligatorio:
1. aplicar `sql/lp2027/007_economics_permissions_up.sql`;
2. ejecutar `sql/lp2027/verify_007_preflight.sql`;
3. continuar solo si pasa.

Si falla: ABORTAR. No ejecutar `007_down` automáticamente.

## 4. Publicación controlada
Solo con autorización expresa REL-02 y con hosting contractualmente habilitado para el uso comercial:
1. registrar head exacto, main, PR #5 y deployment anterior;
2. exigir CI verdes;
3. merge PR #5;
4. verificar main en el SHA esperado;
5. esperar deployment Vercel del SHA esperado;
6. exigir estado READY;
7. no activar persistencias Etapa 2;
8. no cambiar reglas financieras ni superficies diferidas.

## 5. Smoke Production — máximo 15 min
- login Santiago, Mau y empleado;
- Inicio / Mi trabajo / navegación;
- lectura de proyecto;
- cotizador sin guardar;
- expediente existente;
- Economía según permisos;
- payload empleado sin finanzas;
- `POST /api/send-email` sin sesión = 401;
- archivo/restauración visibles solo admin, sin ejecutar sobre registros reales;
- 10 APIs sin 5xx anómalos;
- cron NO se fuerza a enviar correo real durante smoke.

## 6. Cron
- Mantener una sola definición: `vercel.json`.
- No crear segundo scheduler.
- `monthly-email` se prueba con Resend simulado antes de publicación.
- Cron productivo solo queda activo por deployment Production.
- En Hobby la precisión puede caer en cualquier momento de la hora programada; no asumir minuto exacto.

## 7. Reversa
Fallback:
- deployment: `dpl_k6NS1TMvj9dfxtqrXHidoEcgJj3a`;
- commit: `f163c41821d88aae2ea417dc76fddcd27fbeeeda`.

Ante fallo:
1. rollback/promote al deployment anterior;
2. confirmar Production READY en `f163c418...`;
3. NO ejecutar `007_down`;
4. validar login/lectura;
5. restaurar backup solo si existe daño real y con autorización expresa.

## 8. Monitoreo
Durante las primeras 48 h:
- errores runtime;
- 4xx/5xx anómalos;
- autenticación/permisos;
- cero fuga financiera;
- cron sin duplicidad;
- consumo dentro del plan contratado;
- no activar Etapa 2.

## 9. Evidencia
Registrar privacidad/budget GitHub, head/merge, backup/hashes/restore, Gate 007, deployment exacto, smoke, cron, errores y cualquier reversa.

**Este documento no autoriza REL-02.**
