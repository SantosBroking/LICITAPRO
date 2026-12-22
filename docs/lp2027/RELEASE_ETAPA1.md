# LicitaPro 2027 — RELEASE_ETAPA1

Estado: runbook preparado por REL-01. NO autoriza publicación. Se ejecuta solo en REL-02 con autorización expresa de Santiago.

## 1. Pre-checks
- PR #5 DRAFT / OPEN / NOT MERGED.
- lp2027/dev-001 en el head aprobado para REL-02; main y Production registrados antes de iniciar.
- CI push, CI PR y DB-CI verdes; Preview READY y validado por Santiago + Mau.
- D-1, D-2, D-3 y D-5 registrados.
- Todas las banderas LP2027_*_PERSISTENCE en false.
- 10 APIs top-level.
- calc.js, commercial_breakdown.js, IVA, PDFs y reglas financieras aprobadas intactos.
Ante cualquier discrepancia: ABORTAR.

## 2. AUT-BACKUP
Inmediatamente antes de cualquier cambio:
1. Crear pg_dump lógico completo de producción fuera del repo, con permisos restrictivos.
2. Calcular SHA-256 y registrar ubicación segura sin exponer el archivo ni credenciales.
3. Restaurar el dump en PostgreSQL efímero sin conexión a la app.
4. Comparar conteos por cada tabla pública entre origen y restauración. Deben coincidir.
Sin backup + hash + restore probado + conteos iguales: ABORTAR REL-02.

## 3. Gate 007
Orden obligatorio:
1. aplicar sql/lp2027/007_economics_permissions_up.sql;
2. ejecutar sql/lp2027/verify_007_preflight.sql;
3. solo si pasa, continuar al deploy.
Si falla: ABORTAR, sin merge/deploy. En rollback se revierte primero la app; NO ejecutar 007_down automáticamente.

## 4. Publicación
Solo con autorización REL-02:
- revalidar PR #5/head;
- merge PR #5;
- verificar main en el commit esperado;
- esperar Git deployment de Vercel y exigir Production READY sobre ese commit;
- no activar persistencias de Etapa 2.

## 5. Smoke Production — máximo 15 min
Sin capturar finanzas reales:
- login Santiago, Mau y un empleado;
- Inicio y Mi trabajo;
- abrir un proyecto real en lectura;
- navegación 2027;
- cotizador: cálculo sin guardar;
- superficies diferidas sin escrituras productivas;
- expediente existente legible;
- Santiago ve Economía; Mau la ve sin editar finance2027; empleado no la ve;
- payload de empleado sin finance2027 ni llaves financieras;
- POST /api/send-email sin sesión = 401;
- Archivar y Archivados visibles solo para admin, SIN ejecutarlos sobre registros reales.
Fallo de login, fuga financiera, guard de correo, navegación o carga principal: reversa inmediata.

## 6. Reversa — objetivo menor a 10 min
Deployment anterior: dpl_k6NS1TMvj9dfxtqrXHidoEcgJj3a, commit f163c41821d88aae2ea417dc76fddcd27fbeeeda.
1. Promover/reasignar ese deployment.
2. Confirmar Production de nuevo en f163c418...
3. NO ejecutar 007_down.
4. Probar login/lectura.
5. Restaurar backup SOLO si hubo daño real de datos y Santiago lo autoriza.

## 7. Monitoreo 48 h
- errores runtime y 4xx/5xx anómalos;
- fallos/quejas de acceso;
- confirmar que empleados no reciben finanzas;
- no capturar finanzas reales nuevas hasta cerrar las 48 h;
- no activar Etapa 2.

## 8. Etapa 1 / diferido
Etapa 1: navegación, Inicio/Mi trabajo, proyectos/Main Page, cotizador del proyecto, expediente existente, Economía/finance2027 en projects.data, flujo legacy, Admin tras Gate 007 y archivo/restauración lógica.
Etapa 2: cotización independiente productiva, versiones, DF-001, abastecimiento/recepciones, inventario/reservas/movimientos, doc_links/doc_requirements y finanzas en estructura separada.
Las superficies diferidas permanecen sin escritura productiva.

## 9. Evidencia REL-02
Registrar: head/merge, hash y ubicación del backup, restore/conteos, Gate 007, deployment Production/commit, smoke Santiago-Mau-empleado, 401 de send-email, monitoreo y cualquier reversa.

**Este documento no autoriza merge, SQL remoto ni deploy.**
