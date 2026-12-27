# LicitaPro · Operación integrada

**Estado de la entrega**  Desarrollo verificable con datos ficticios. La publicación sigue bloqueada. Base de comparación en Git `22a64c2` de `lp2027/dev-001`. La rama de trabajo es `lp2027/operacion-integrada`. El nuevo servidor de demostración no se utiliza en producción.

## Recorrido de aceptación

1. En Inicio, abrir Por cobrar y elegir un importe. Economía debe mostrar el proyecto correspondiente. La cobertura expresa cuántos proyectos tienen un valor calculable. Ausencia de datos y cero tienen significados distintos.
2. Abrir Cartera y buscar por folio, responsable, cliente o nombre anterior. Probar otra sociedad y volver a Global. Con roles explícitos, el filtro sigue a la gestora. Las denominaciones históricas incompatibles quedan sin clasificar. El filtro facilita la navegación y no otorga acceso.
3. En Prioridades, abrir una solicitud. Solo esa solicitud cambia a leída. Una decisión requiere intervención del perfil facultado. Las señales se agrupan por referencia y las fechas incluyen el horizonte de 30 días. Los contadores son vistas que pueden coincidir entre sí.
4. En Inventario → Compras, elegir OC-SIM-040 para registrar un vehículo de una partida confirmada. En Recepciones también es posible ingresar una unidad sin OC. Introducir un VIN ficticio distinto, ubicación y referencia. Verificar Existencias y Movimientos. Para devolver, abrir Recepciones e indicar el motivo. Una reserva o asignación vigente lo impide. La devolución genera un movimiento inverso y archiva la unidad. Los borradores independientes no se autorizan solos.
5. Cambiar a empleado en la franja de demostración. Verificar ausencia del resumen financiero y de botones para recibir o devolver. Reiniciar datos restablece la simulación en este navegador. No introducir información real.

## Decisiones y límites

- Las OC confirmadas computan con IVA. Los saldos por pagar y cobrar se presentan sin IVA. La utilidad usa el cálculo de cada cotización y el supuesto interno del 50 % del excedente de IVA por defecto. El total suma proyectos sin eliminar operaciones entre empresas. No equivale a un estado consolidado ni a una determinación fiscal. Se mantuvieron los motores protegidos.
- Se reutilizan las reglas existentes de fechas, compromisos, estados y documentos. Hay accesos directos, vista clásica administrativa y menú móvil. Se esperan las respuestas de guardado y las revisiones se comparan antes de actualizar una decisión. No se fusionan entidades ni se asignan sociedades por semejanza.
- La simulación guarda ingresos, movimientos y unidades en el mismo estado local. Conserva referencias de evidencia, sin subir archivos. No modela transacciones entre navegadores. El selector de perfiles se limita a la demostración. Los permisos y la concurrencia reales requieren validación independiente.
- El envío programado exige GET y autenticación mediante CRON_SECRET. Si falta, se bloquea. Configurarlo solo tras autorización en el gestor de secretos de cada destino que se active. Verificar los destinatarios existentes y evitar ejecutar simultáneamente dos programadores.
- Publicar solo código revisado. Las capturas y los respaldos deben quedar fuera del repositorio. Nunca colocar identificadores de cuentas, contactos, archivos reales ni secretos en fixtures o mensajes de error.

## Relación con los bloques anteriores

| Bloque | Evidencia disponible y alcance |
|---|---|
| B0 | Runtime de demostración, cierre de los diez endpoints fuera de producción y servidor local sin CDN ni cliente real. |
| B1 | Indicadores, fechas de negocio, atrasos, entregas discordantes y agenda probados con escenarios ficticios. |
| B2 | Auditoría de demo y prueba aislada de 008. Pendiente comprobar escrituras y objetos reales de Storage. |
| B3 | Separación de perfiles, aprobación exclusiva, filtrado en lectura y respuesta de guardado, último administrador y SQL 009. Faltan identidades autorizadas y prueba de acceso directo con Auth real. |
| B4 | OC, comprobante de firma simulado, IVA, compromiso, historial, SQL 010 y recepción por partida. Pendiente conciliación histórica y políticas de archivos. |
| B5 | Flujo de estados con doble cierre y SQL 011. Clasificación de históricos sujeta a validación. |
| B6 | Gestora, licitante y emisora independientes, recordatorios privados y SQL 012. Pendiente conciliación del directorio. |
| B7 | Regresión de cotización, desglose por unidad, proyección y bloque fiscal. Sin recalcular versiones. |
| B8 | Se propone 013 para unicidad de folios por espacio y protección de historial. Revisar colisiones previamente. No acumular el índice alternativo del SQL pendiente de B8. |
| B9 | Centro de operación y acceso administrativo a la vista clásica. |
| B10–B15 | No se localizó una especificación completa y versionada de esos seis bloques. Se probaron capacidades transversales de comercial, inventario, expedientes, permisos y reportes según el código disponible. No se certifica equivalencia con requisitos ausentes. |
| B16 | Pendiente de los controles y autorizaciones que siguen. |

La Etapa 1 mantiene desactivada en producción la nueva persistencia de cotizaciones independientes, versiones, DF-001, abastecimiento, inventario y vínculos y requisitos documentales. Consultar `src/lib/release_stage1_2027.js`. Para habilitar cada módulo se necesita un adaptador persistente validado de extremo a extremo, con autorización de servidor, auditoría y recuperación. Cambiar una bandera por sí sola no satisface este requisito.

## Reproducción en un entorno desechable

Desde la raíz del repositorio con Chromium en /usr/bin/chromium. Se requiere acceso a paquetes solo para preparar las herramientas. No cargar variables productivas. El servidor escucha en el puerto 3000. Usar una máquina aislada con acceso privado.

```sh
npm install --prefix /tmp/lp-lab --no-save --ignore-scripts --no-audit --no-fund react@18.2.0 react-dom@18.2.0 esbuild@0.25.12 xlsx@0.18.5 pdfjs-dist@3.11.174 jszip@3.10.1 playwright@1.51.1
node scripts/preview-isolated.mjs /tmp/lp-lab/node_modules
```

En otra terminal, desde la misma raíz

```sh
export LP_BROWSER_MODULE=/tmp/lp-lab/node_modules/playwright/index.mjs
node --test src/lib/*.test.js src/demo/*.test.js
LP_LOCAL_PREVIEW=1 node scripts/b3_browser_smoke.mjs
node scripts/operations_smoke.mjs
node scripts/vercel_operational_fixture_bench.mjs
node scripts/cloudflare_build.mjs
node scripts/cloudflare_operational_fixture_bench.mjs
```

La validación local usó Node 24 y Chromium. El flujo de CI del repositorio usa Node 22. Repetir allí para la revisión que se quiera promover. Los ensayos de API sustituyen la red. El tiempo de CPU local es variable y no representa latencia del proveedor.

Para PostgreSQL 16 crear una base **vacía y efímera**, con usuario de laboratorio y sin enlace a otros sistemas. Reproducir los pasos de `.github/workflows/db-ci.yml` desde la línea de base. Incluyen casos negativos, concurrencia, reversiones y reaplicaciones. Los archivos 000, test, shim y semillas solo se usan en laboratorio. Las pruebas de 013 comprueban colisión dentro de un espacio, reutilización entre espacios y bloqueo de DELETE incluso con una política permisiva. La política restrictiva actúa sobre roles sujetos a RLS. No protege contra el propietario con privilegios de evasión, service_role ni la eliminación de objetos en Storage.

## Condiciones previas a publicar

1. Validar alcance de los bloques pendientes y decisiones históricas con el propietario. Cubrir V01–V05 según cada bloque, V06/V17/V19 de directorio, V07 de proyección y V09–V11 de identidades, alias y ciclos. Registrar excepciones sin modificar originales. Verificar la matriz V08 y el aprobador único. Revisar exposición del repositorio y de los datos de configuración heredados antes de liberar.
2. Comparar esquema, columnas, RLS, índices, funciones, triggers y permisos directos con la instancia de destino autorizada. La base reconstruida no reproduce todo el servicio. Preparar diferencias mínimas por módulo. Resolver duplicados de folio y VIN con evidencia y aceptación individual. Nunca ejecutar la cadena de CI sobre el destino.
3. Confirmar en gestión de secretos los identificadores LP_APPROVER_USER_ID y LP_OC_SIGNER_IDS y el secreto de cron. Verificar mediante sesiones independientes al empleado, administrador con y sin permisos económicos, aprobador, firmante y cuenta inactiva. Incluir acceso directo a tablas, objetos y API. Una capacidad ausente debe impedir la operación.
4. Ensayar el cambio completo en una instancia autorizada separada, con correo externo bloqueado. Revisar concurrencia, permisos por empresa, expedientes y PDFs, navegador móvil, accesibilidad por teclado y lector, errores, rendimiento y recuperación. Bloquear la promoción si hay pérdidas, permisos excesivos o resultados financieros inexplicados.

## Respaldo, restauración y publicación futura

1. Obtener autorización expresa para la ventana y el alcance exacto. Designar responsables de aplicación, base y aceptación. Registrar SHA y despliegue anterior, versión de esquema, configuración sin valores secretos, hora de corte y objetivos de pérdida y tiempo de recuperación aceptados.
2. Suspender escrituras, trabajos programados y envíos. Crear respaldo administrado o punto de recuperación, exportación cifrada de esquema y datos, roles y permisos según soporte del proveedor. Incluir Auth mediante su procedimiento oficial y copiar por separado objetos y versiones de Storage con manifiesto de rutas, tamaños y SHA-256. Guardar fuera del repositorio con acceso restringido. Un volcado SQL solo contiene metadatos de archivos.
3. Restaurar en destino vacío aislado y sin salida externa. Comparar recuentos y huellas ordenadas por tabla, referencias, roles, políticas y secuencias. Verificar hashes de los objetos, apertura de originales, relaciones entre usuarios y perfiles, bitácora, aprobaciones abiertas, montos e impuestos por sociedad. Registrar duración y resultado. Si difieren, mantener la publicación bloqueada.
4. En laboratorio se usaron bases distintas, un volcado de formato personalizado y restauración con parada ante error. Ejemplo reproducible solo con datos sintéticos en un servidor local desechable

```sh
pg_dump -Fc lp_lab -f lp_lab.dump
createdb lp_restore
pg_restore --exit-on-error -d lp_restore lp_lab.dump
```

5. Tras autorización específica, revisar el PR y fijar la revisión exacta. Aplicar únicamente los cambios aprobados y compatibles, con auditoría activa antes de habilitar escrituras. Revisar cada precondición y resultado. Desplegar el artefacto verificado y validar primero en lectura. Autorizar pruebas de escritura por separado. Vigilar errores, accesos, saldos, duplicados, auditoría y colas antes de reabrir. Reactivar un solo programador tras comprobar que no hay envíos pendientes duplicados.

## Reversión

- Ante accesos indebidos, discrepancias financieras, pérdida documental, fallos de escritura o auditoría incompleta, detener operaciones y programadores. Conservar registros de incidencias y un respaldo adicional del estado posterior al corte.
- Volver al despliegue anterior por su identificador verificado solo si es compatible con el esquema presente. Mantener protecciones compatibles. No encadenar archivos down ni desactivar RLS para recuperar disponibilidad. El down de 013 retira protecciones y requiere una decisión explícita.
- Si hay incompatibilidad o daño, restaurar el punto previo en una instancia separada. Recuperar objetos y Auth, comparar el manifiesto y conciliar por identificador cada escritura posterior con su autor, versión y evidencia. No sobrescribir la base vigente ni repetir firmas o correos. Cambiar el destino solo con autorización y controles superados.
- Repetir las pruebas de aceptación y documentar diferencias, tiempos y responsables antes de reabrir. El ensayo SQL local con sustitutos de Auth y Storage no acredita la recuperación integral del servicio.
