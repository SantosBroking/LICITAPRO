> **SUPERSEDED — NO USAR PARA PUBLICACIÓN.** La ruta vigente es `REL_02_VERCEL_RUNBOOK.md`. Este archivo se conserva solo como evidencia histórica de REL-01B.

# LP-2027 — REL-02 / RUNBOOK CLOUDFLARE FREE

Estado: PREPARADO. Este documento NO autoriza publicación, merge, migración ni cambios productivos.

## 0. Gates obligatorios antes de REL-02
- REL-01 y REL-01B cerradas.
- GitHub `SantosBroking/LICITAPRO` privado.
- GitHub Actions con política de cero sobrecargo: uso incluido + hard stop/budget; no habilitar runners de pago.
- Cloudflare autenticado permanentemente en cuenta Free, sin billing write.
- Proyecto Pages/Workers Free creado sin dominio productivo conectado.
- Preview Cloudflare aislado y CI verdes.
- Benchmark aislado de las 10 APIs: todas HTTP 200, servicios simulados, p95 CPU < 10 ms.
- Cron validado con exactamente un envío simulado y cero correos reales.
- PR #5 DRAFT / OPEN / NOT MERGED hasta autorización REL-02.
Ante cualquier discrepancia: ABORTAR.

## 1. AUT-BACKUP — inmediatamente antes del primer cambio productivo
El backup debe cubrir DOS capas:
1. PostgreSQL completo mediante dump lógico fuera del repositorio.
2. Supabase Storage: copia de todos los objetos del bucket privado, preservando rutas.

Evidencia obligatoria:
- SHA-256 del dump y manifiesto/hash de objetos de Storage;
- permisos restrictivos y ubicación segura;
- restauración del dump en PostgreSQL efímero;
- comparación de conteos por tabla;
- restauración de una muestra/total de objetos de Storage en destino temporal o verificación hash byte-a-byte;
- registrar conteo de buckets/objetos antes y después.

Sin backup + hashes + restore probado: ABORTAR.

## 2. Gate 007
Orden obligatorio:
1. aplicar `sql/lp2027/007_economics_permissions_up.sql`;
2. ejecutar `sql/lp2027/verify_007_preflight.sql`;
3. solo si pasa, continuar.
Si falla: ABORTAR. No ejecutar `007_down` automáticamente.

## 3. Publicación controlada
Solo tras autorización expresa REL-02:
1. registrar head exacto de `lp2027/dev-001`, `main` y PR #5;
2. exigir CI push/PR/DB-CI verdes;
3. merge PR #5;
4. verificar `main` en el SHA esperado;
5. construir artefacto Cloudflare desde ese SHA exacto;
6. configurar únicamente secretos ya existentes necesarios: SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, RESEND_API_KEY;
7. fijar `LP_DEPLOY_ENV=production` exclusivamente en el deployment productivo;
8. desplegar Pages/Worker en Cloudflare Free;
9. NO activar persistencias Etapa 2;
10. NO eliminar ni modificar el deployment Vercel anterior durante la ventana de validación.

## 4. Smoke Production — máximo 15 min
- login Santiago, Mau y empleado;
- Inicio/Mi trabajo/navegación;
- lectura de proyecto;
- cotizador sin guardar;
- expediente existente;
- Economía según permisos;
- payload empleado sin finanzas;
- /api/send-email sin sesión = 401;
- archivo/restauración visibles solo admin, sin ejecutar sobre registros reales;
- verificar las 10 APIs sin 5xx anómalos;
- verificar una ejecución manual/simulada del cron SIN correo real durante smoke.
Fuga financiera, fallo auth, navegación o carga principal => reversa.

## 5. Reversa
Fallback preservado:
- Vercel Production: `dpl_k6NS1TMvj9dfxtqrXHidoEcgJj3a`
- commit: `f163c41821d88aae2ea417dc76fddcd27fbeeeda`

Si Cloudflare falla:
1. retirar/evitar el hostname productivo Cloudflare o devolver el acceso operativo al endpoint Vercel previo;
2. confirmar Vercel READY en `f163c418...`;
3. NO ejecutar `007_down`;
4. validar login/lectura;
5. restaurar backup solo ante daño real y autorización expresa de Santiago.

## 6. Monitoreo 48 h
- errores Worker/Pages y 4xx/5xx anómalos;
- CPU/requests dentro de límites Free;
- autenticación y permisos;
- cero fuga financiera;
- cron: una sola programación, sin duplicidad Vercel/Cloudflare;
- no activar Etapa 2.

## 7. Evidencia REL-02
Registrar: privacidad/budget GitHub, cuenta/proyecto Cloudflare Free, head/merge, backup y hashes, restore, Gate 007, deployment exacto, smoke, cron único, CPU, monitoreo y cualquier reversa.

**No ejecutar este runbook sin autorización expresa REL-02.**
