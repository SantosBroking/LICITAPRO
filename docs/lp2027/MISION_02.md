# LicitaPro · Misión 02 · Planes de ejecución

**Desarrollo aislado.** Rama `lp2027/mision-02` a partir de `c604e83` en `lp2027/operacion-integrada`. Todos los ejemplos son sintéticos. La ruta `/#planes` requiere el servidor aislado con PostgreSQL. El sitio estático por sí solo no habilita la operación. No hay conexión de este laboratorio a producción.

## La decisión de diseño

La unidad de trabajo es el lote comprometido por una sociedad gestora. Puede nacer antes del fallo. La propuesta elegida fija el presupuesto. Cada orden explica una parte de la necesidad, cada VIN explica una parte de una orden y cada acta delimita lo facturable. Una factura o una orden conserva su propio saldo. A cada paso se vuelve a calcular qué falta y quién puede resolverlo.

En la rama anterior ya existían cotizaciones, permisos, alertas, expedientes, órdenes y recepción individual. El [recorrido previo](OPERACION_INTEGRADA.md) permite contrastarlos. Las siguientes diferencias se refieren a los procesos efectivamente probados en desarrollo. No se hicieron estudios del tiempo del personal ni se infieren prácticas fuera del sistema.

| Problema | Cómo se resolvía en el recorrido anterior | Cambio verificable y decisión que facilita |
|---|---|---|
| Rentabilidad antes del fallo | Consultar la cotización y trasladar los datos para planear la ejecución. | Partir de un proyecto, revisar ocho campos propuestos en el ejemplo simple, guardar alternativas y ver cupos. Registrar un fallo externo fija la opción y crea pendientes sin emitir una OC. |
| Competencia por el taller | Consultar fechas por proyecto y contrastar por separado los recursos disponibles. | Definir capacidad por sociedad, probar la carga antes del fallo y reservar tras él. Si dos lotes compiten por los mismos cupos se rechaza la segunda escritura. Cambiar la llegada puede exigir reprogramar. |
| Selección de proveedor y costo de entrega | Revisar precios, fechas y presupuesto en distintos pasos. La OC confirmada ya afectaba compromisos. | Comparar precio con flete, cantidad atendible, vigencia y llegada. La oferta tardía no admite OC. Un exceso contra la parte contratada abre una explicación con medida correctiva y conserva el presupuesto. |
| Recepción y reposición | Elegir la partida, ingresar VIN, ubicación y comprobante por cada vehículo. La devolución individual ya existía. | Una recepción admite varios VIN con datos comunes. Un rechazo revierte todo el lote enviado. La devolución de una unidad reabre el faltante de la OC y activa la reclamación hasta la reposición. |
| Evidencia como condición de despacho y factura | Consultar referencias de documentos y comprobar por separado que se cumplía el requisito. | Exigir un PDF por sociedad o plan, conservar versiones, revisar con otro perfil y comprobar vigencia en el servidor en la entrega o facturación. Un mismo original común puede cubrir varios lotes. |
| Seguimiento de saldos | Partir de la ficha económica y vigilar cobros y compromisos. | Seleccionar VIN del acta para determinar el importe, registrar la factura externa y calcular su vencimiento. Una promesa mueve el seguimiento sin cambiar el contrato. Un contrarregistro reabre el saldo y preserva la trayectoria. |
| Capital de trabajo | Consultar importes y fechas, luego ordenar entradas y salidas para estimar el faltante diario. | Conservar dos calendarios comparables por lote o sociedad. Ver el mayor déficit, su fecha y la variación contra presupuesto. Un cobro tardío puede exigir capital transitorio aun cuando no cambie el saldo final. |

**Seguimiento transversal.** Al consultar la operación, el servidor genera acciones por fallo, cupo, faltante, conflicto de fecha, reposición, desviación, evidencia, acta, promesa y saldo. Las ordena por fecha y propone una persona habilitada o señala la falta de responsable. El administrador puede delegar con motivo dentro de las facultades permitidas. La decisión reservada no se delega. La acción desaparece al resolverse la causa. No hay un proceso en segundo plano que contacte a terceros.

## Práctica reproducible con datos sintéticos

Usar el selector de perfiles de la franja de prueba. Para repetir en la misma base, usar nuevos folios, VIN y referencias de movimiento. Las fechas son relativas a la fecha de negocio que aparece en el plan. Conservar cinco PDF ficticios de hasta 2 MiB para fallo, OC, evidencia, acta y factura. Ninguna operación de prueba transfiere fondos, firma, timbra ni contacta a proveedores.

### 1. Decidir antes de comprometerse

En BROKING, partir del proyecto ficticio Delta con una partida de 11 vehículos. Comprobar folio, nombre, cliente, modelo, cantidad, costo, venta y responsable. Algunos pueden requerir corrección si no existe coincidencia en el directorio. Verificar fecha y plazo. Abrir la cotización de origen desde el plan para contrastar la referencia. Si ya hay un plan creado, abrirlo desde el proyecto.

Con precio de 520 200 MXN y costo de 410 000 por vehículo, la venta es de 5 722 200 y la utilidad interna proyectada de 1 128 600. Guardar otra propuesta con costo de 432 000 y el mismo precio. El presupuesto sube 242 000 y la proyección baja a 903 289,66. Revisar Capacidad y Compras. La comparación por sí sola no adjudica, reserva ni compra.

### 2. Ejecutar una operación completa desde cero

1. Con el perfil ficticio Santiago, crear un lote de tres furgones a 100 000 de costo y 150 000 de venta por unidad, entrega en 21 días y crédito de 10 días. Comparar otra propuesta de 110 000 y 160 000. Esas dos propuestas producen la misma utilidad interna con distinta inversión. Registrar con PDF el fallo recibido para la base. Verificar en Seguimiento que aparecen compra y cupos sin orden emitida.
2. En Capacidad, definir al menos tres lugares libres hoy y reservar el lote. Para comprobar competencia, intentar reducir el cupo por debajo de lo ocupado. El servidor lo impide. La prueba SQL enfrenta dos reservas simultáneas en tres días de un cupo cada uno.
3. En Compras, registrar un proveedor a 80 000 por unidad con llegada en 24 días y otro a 101 000 por unidad más 6 000 de flete por orden, llegada en tres días. Ofrecer tres unidades y vigencia de cuatro días. Solo el segundo cumple el plazo. Vincular su OC ya firmada con vencimiento en ocho días, PDF y motivo. Comprobar costo de 103 000 por unidad y desviación de 9 000. Documentar causa y medida. El presupuesto permanece en 300 000.
4. Verificar el conflicto entre reserva y llegada antes de recibir. Reprogramar si la llegada no cambia. El ensayo continúa con una recepción anticipada hoy. En Almacén, recibir dos VIN, devolver uno por daño y recibir dos VIN distintos. Los pendientes de OC cambian de 3 a 1, 2 y 0. Quedan tres disponibles y un antecedente de devolución. La llegada efectiva resuelve el conflicto.
5. Agregar en Expediente una constancia de entrega con vigencia de 90 días. Cargar el PDF y comprobar el bloqueo en Entrega. Cambiar a Mauricio (Admin), revisar el original y registrar aceptación motivada. La prueba de servidor también adelanta el reloj, bloquea una versión vencida y exige una nueva revisión.
6. Entregar los tres VIN con acta. En Cobranza, registrar factura externa de 450 000, promesa para dentro de cinco días y cobro parcial de 200 000. En Seguimiento deben quedar la obligación de 309 000 y el cobro de 250 000. El plazo contractual de diez días sigue visible.
7. Guardar en Caja un escenario con 50 000 disponibles después del cobro, demora de 20 días y 0 % de incremento. Abrir otra sesión y recuperar el escenario. Las fechas del escenario guardado permanecen fijas. Una simulación posterior usa la fecha de la nueva consulta.
8. En una copia del ejercicio, completar el cobro de 250 000 y registrar el pago externo de 309 000 con referencias distintas. Verificar saldos y cola del lote en cero. Contrarregistrar con motivo para observar cómo se reabre la obligación. La prueba de navegador concluye en cero. La de servidor ensaya la corrección antes de conciliar.

| Movimiento en MXN | Calendario base | Con demora |
|---|---:|---:|
| Disponible tras el abono previo | 50 000 | 50 000 |
| Día 5, cobro esperado en el caso base | 300 000 | 50 000 |
| Día 8, obligación de proveedor | −9 000 | −259 000 |
| Día 25, cobro en el caso demorado | −9 000 | −9 000 |
| **Financiamiento máximo** | **9 000** | **259 000** |

La diferencia de 250 000 permite decidir si hace falta negociar el vencimiento o asegurar liquidez antes del día 8. El cálculo no recomienda ni contrata crédito. El ejercicio SQL usa importes mil veces menores y verifica déficits de 9 y 259.

### 3. Tiempo y captura

Con la orden abierta en ambos casos, el mismo navegador procesa los mismos cinco VIN ficticios. El recorrido anterior usa Inventario → Compras → OC-SIM-040. El nuevo usa el almacén de un plan con una OC por cinco. Se cronometra desde el primer botón de recepción hasta que se muestra el quinto ingreso. Se comprueba que las cinco unidades están disponibles. Quedan fuera la preparación, el ingreso a la aplicación, el armado de la lista y las decisiones humanas.

| Chromium local | Formularios | Selecciones de partida | Campos llenados | Envíos | Tres tiempos en ms | Mediana en ms |
|---|---:|---:|---:|---:|---|---:|
| Individual | 5 | 5 | 15 | 5 | 3549 / 2545 / 2534 | 2545 |
| Por lote | 1 | 0 | 3 | 1 | 585 / 461 / 631 | 585 |

La reducción observada fue de cuatro envíos y doce capturas de campos, con una mediana 1960 ms menor en automatización. El usuario sigue obteniendo los cinco VIN. El nuevo flujo permite pegar la lista. Con tres repeticiones locales no se puede extrapolar una productividad humana ni una latencia de producción. Para el resto de los procesos se demostraron cambios de intervención y prevención, sin asignarles ahorros de tiempo hipotéticos.

## Arquitectura y límites de confianza

- **Interfaz.** `src/execution/` utiliza la misma aplicación React. Proyecto, Trabajo e Inventario consultan el registro compartido. La referencia al proyecto y la copia inicial permiten volver al origen sin reescribir su cotización. Desde el proyecto se permite un lote vinculado. Para varias partidas se requiere delimitar el lote. Los planes también pueden crearse de forma independiente.
- **Aplicación.** `server/operations/model.js` calcula comparaciones, cupos, obligaciones, tareas y escenarios. `commands.js` valida transiciones y autoridad. `read.js` filtra el resultado antes de devolverlo. `store.js` resuelve pertenencia, transacción y descarga. Los importes se guardan en centavos. Las fechas siguen el calendario de negocio de la aplicación.
- **Persistencia.** PostgreSQL mantiene en `lp_execution.books` un estado JSONB con revisión por espacio y gestora. `members` contiene habilitaciones explícitas. `changes` conserva actor, revisión, hora, identificador, huella del comando y detalle. `identities` impide duplicar códigos, VIN y proyectos. `originals` guarda bytes y SHA-256 de cada PDF. Los últimos tres registros son de solo inserción para el servicio. La bitácora visible muestra los últimos 150 eventos de la sociedad filtrados por el plan.
- **Consistencia.** El servidor toma un bloqueo de fila para escribir y exige la revisión recibida. Un reintento idéntico con el mismo UUID y actor devuelve el estado sin repetir el evento. Un conflicto produce 409. Estado, auditoría, identificadores y PDF se confirman juntos o se revierten. Ante respuesta incierta, actualizar y revisar la bitácora antes de repetir. La revisión compartida puede exigir recargar incluso si otro usuario modificó un lote distinto.
- **Laboratorio.** `scripts/preview-isolated.mjs` habilita la ruta solo al arrancar con el socket de PostgreSQL. `scripts/operations-lab.mjs` sirve sesiones sintéticas de una hora y comandos por POST en el mismo origen. El navegador no dispone de conexión SQL. El selector permite asumir cualquier perfil de prueba. Mantener el servidor privado. Los módulos anteriores de la simulación conservan su almacenamiento local. Restablecerlo no borra los planes en PostgreSQL. En el laboratorio los proyectos nuevos de la aplicación anterior son locales y su vínculo es de prueba.
- **Adaptador futuro.** `server/operations/adapter.js` recibe una conexión privada, proveedor de identidad compatible con Supabase Auth, espacio y listas autorizadas. Verifica token, perfil activo, permisos explícitos y proyecto SQL de la gestora. Exige la etapa aislada y rechaza el entorno de producción. Se probó con PostgreSQL real y proveedor de identidad sustituido. No hay ruta productiva ni cambio de configuración remota.
- **Seguridad.** RLS está habilitado en las cinco tablas. Solo el rol técnico privado recibe políticas de servicio mediante un paso separado. Ese rol puede consultar todas las sociedades y el servidor debe aplicar la separación de filas. El rol no puede otorgarse membresías. Un administrador de base privilegiado continúa siendo una autoridad de confianza. No se concede acceso directo a perfiles del navegador.

| Acción | Condición del servidor dentro de la sociedad |
|---|---|
| Consultar operación y presentar evidencia | Miembro activo. Los perfiles sin lectura económica reciben una proyección sin costos, caja, facturas, ofertas ni historial económico. Pueden descargar las constancias y actas operativas de la sociedad. |
| Crear plan y alternativas, proponer proveedor, explicar desvío, facturar, registrar movimientos y simular | Escritura económica explícita. |
| Registrar fallo o vincular OC | Aprobador único o firmante habilitado respectivamente, también con escritura económica. Se exige el PDF externo. |
| Programar taller, recibir, devolver, definir requisitos, revisar y entregar | Administración. Se rechaza la revisión por el mismo usuario que presentó la versión. |
| Delegar una tarea | Administración y destinatario habilitado según la tarea. En compras y finanzas se exige escritura económica de ambos. El fallo queda reservado. |

### Decisiones de alcance tomadas en desarrollo

- Un lote de vehículos homogéneos y una gestora por plan. La capacidad se comparte entre sus planes por día natural, incluidos fines de semana si se definen. Sin cupos declarados no hay capacidad. Las reservas se pueden ajustar hasta la primera entrega. La entrega se limita al cupo acumulado y a unidades disponibles. La simulación no modela duración por equipamiento, horas de técnico ni recursos cruzados entre sociedades.
- MXN con IVA para precio, OC y liquidez. Se reutilizan `calcCotizacion` y `ocPriceV2`. Para esta comparación simple se usa la hipótesis interna vigente del 50 % del excedente de IVA con la tasa estándar. No se recalculan versiones históricas. Fianzas, servicios, otros conceptos y reglas específicas de una cotización completa pueden cambiar el resultado. Los saldos de caja incluyen IVA y no se suman directamente a las vistas anteriores sin IVA.
- El flete se carga una vez por OC. El precio comparado se calcula sobre la cantidad atendible. Reducir cantidades puede aumentar el costo unitario efectivo. La devolución abre una reposición, sin generar automáticamente una nota de crédito. La factura registrada cubre una sola acta completa. La corrección de entradas o salidas conserva el original.
- La caja se calcula por gestora o plan adjudicado, sin consolidación intercompañía. Los egresos preceden a los ingresos del día. Se parte del efectivo actual, con movimientos reales ya incluidos. Las compras no contratadas se proyectan hoy con el sobrecosto indicado. La demora aplica solo a ingresos abiertos. La fecha estimada de entrega considera plazo, reservas y llegadas pendientes. Los flujos vencidos se ubican hoy. Los supuestos se conservan junto a los resultados. Proyección y registro operativo carecen de efecto contable, fiscal o jurídico.
- El control de vigencia usa la última versión aceptada aún vigente. Una renovación sin revisar no retira por sí sola una versión anterior todavía válida. Se avisa a 14 días. Los PDF reciben validación básica de formato, tamaño e integridad. No se verifica validez jurídica, firma digital ni ausencia de malware.

## Pruebas y reproducción

Se ejecutaron pruebas de servidor sobre PostgreSQL 16, navegador Chromium en Linux y Node 24. La regresión heredada pasó 349 de 349. Se probaron los flujos de B3–B7, navegación e inventario, y las rutas anteriores de Vercel y Cloudflare con red simulada. La prueba nueva verifica dos contextos de navegador y la vista de caja en 1440, 768, 390 y 320 píxeles. En SQL se usaron conexiones distintas, escrituras concurrentes, duplicados, versiones de documentos, denegación de privilegios, saldos, delegación y reapertura. La identidad del proveedor es ficticia. Estos ensayos no certifican Auth, Storage, red ni rendimiento de los proveedores.

### Laboratorio independiente

Desde la raíz de la rama, en una máquina privada de un solo usuario con Node, npm, Chromium en `/usr/bin/chromium` y utilidades de PostgreSQL 16 en PATH. Trabajar como usuario sin privilegios del sistema, sin variables ni conexiones de otros entornos. El directorio nuevo debe ser privado. La autenticación local de confianza se limita a ese socket desechable, sin escucha TCP. No usar el procedimiento sobre una instalación compartida.

```bash
set -eu
export LAB="$(mktemp -d /tmp/lp02.XXXXXXXX)"
export PGHOST="$LAB" PGPORT=55432 PGUSER=postgres
export LP_BROWSER_MODULE="$LAB/node_modules/playwright/index.mjs"
npm ci --prefix server/operations --ignore-scripts --no-audit --no-fund
npm install --prefix "$LAB" --no-save --ignore-scripts --no-audit --no-fund react@18.2.0 react-dom@18.2.0 esbuild@0.25.12 xlsx@0.18.5 pdfjs-dist@3.11.174 jszip@3.10.1 playwright@1.51.1
initdb -D "$LAB/data" -U postgres --auth-local=trust --auth-host=reject
pg_ctl -D "$LAB/data" -l "$LAB/pg.log" -o "-k $LAB -p 55432 -h ''" -w start
psql -X -v ON_ERROR_STOP=1 postgres -c 'create role lp_lab_app login nosuperuser nobypassrls'
for db in lp_m2 lp_m2_test
do
  createdb "$db"
  psql -X -v ON_ERROR_STOP=1 -v app_role=lp_lab_app "$db" \
    -f sql/lp2027/014_operations_up.sql -f sql/lp2027/014_operations_role.sql
  node scripts/setup-operations.mjs "$PGHOST" "$db"
done
node scripts/preview-isolated.mjs "$LAB/node_modules" "$PGHOST" 3017 > "$LAB/test.log" 2>&1 &
test_server=$!
node scripts/preview-isolated.mjs "$LAB/node_modules" "$PGHOST" > "$LAB/preview.log" 2>&1 &
preview_server=$!
```

La aplicación privada usa 3000 y la base `lp_m2`. El servidor 3017 solo escucha en localhost y utiliza `lp_m2_test`. Confirmar que los registros no tienen errores y que ambos responden. En la misma sesión, sustituir la ruta por un PDF sintético. Los scripts automatizados reutilizan un PDF de prueba como entrada en distintas etapas. La aceptación manual permite usar documentos separados.

```bash
PDF=/ruta/a/archivo-ficticio.pdf
node scripts/operations-db-test.mjs "$PGHOST" "$PDF"
node scripts/operations-browser-test.mjs "$PDF"
for intento in 1 2 3
do
  node scripts/operations-time-test.mjs "$PDF"
done
node --test src/lib/*.test.js src/demo/*.test.js
LP_LOCAL_PREVIEW=1 node scripts/b3_browser_smoke.mjs
node scripts/operations_smoke.mjs
```

### Restauración y desactivación ensayadas

En el laboratorio se restauró un volcado de formato personalizado en otra base del mismo clúster. Coincidieron recuentos y huellas de filas ordenadas de cinco tablas, con 2 registros de sociedad, 16 membresías sintéticas, 26 eventos, 5 PDF y 12 identificadores. Se verificaron las cinco huellas SHA-256 desde los bytes. Se aplicó la desactivación en la copia, se reaplicaron estructura y permisos técnicos y quedaron cero membresías activas y cinco PDF. Los roles del clúster ya existían. Este ensayo cubre el nuevo esquema, sin Auth ni Storage externos.

```bash
pg_dump -Fc -d lp_m2 -f "$LAB/operaciones.dump"
createdb lp_m2_restore
pg_restore --exit-on-error -d lp_m2_restore "$LAB/operaciones.dump"
for db in lp_m2 lp_m2_restore
do
  for tabla in books members changes originals identities
  do
    psql -XAt -v ON_ERROR_STOP=1 "$db" -c "select '$tabla',count(*),md5(string_agg(to_jsonb(t)::text, '' order by to_jsonb(t)::text)) from lp_execution.$tabla t"
  done > "$LAB/$db.filas"
done
diff "$LAB/lp_m2.filas" "$LAB/lp_m2_restore.filas"
psql -XAt lp_m2_restore -c "select count(*),bool_and(sha=encode(sha256(bytes),'hex')) from lp_execution.originals"
psql -X -v ON_ERROR_STOP=1 -v app_role=lp_lab_app lp_m2_restore \
  -f sql/lp2027/014_operations_down.sql -f sql/lp2027/014_operations_up.sql \
  -f sql/lp2027/014_operations_role.sql
psql -XAt lp_m2_restore -c 'select count(*) from lp_execution.members where active'
kill "$test_server" "$preview_server"
pg_ctl -D "$LAB/data" -w stop
```

El archivo down desactiva membresías, conserva historial y no revoca por sí mismo todos los privilegios técnicos. Detener el adaptador antes de desactivar. Para retirar servicio, revocar además su acceso según el procedimiento del administrador. La recuperación de acceso humano siempre requiere habilitación explícita.

## Estado del blueprint y diferencias

Se contrastaron [la revisión anterior](OPERACION_INTEGRADA.md), los documentos de B2 a B7, las migraciones disponibles y las [decisiones financieras](LP_2027_QA_04_DECISIONES_FINANCIERAS.md). La rama de referencia es recuperable. Estos estados expresan evidencia parcial de desarrollo.

| Bloque | Evidencia y brecha |
|---|---|
| B0 | Servidor aislado, dependencias locales y rutas externas cerradas. Planes requiere además la marca de laboratorio y la base. |
| B1 | Alertas y fechas heredadas. Los planes calculan tareas por obligación y responsable en cada consulta. No hay aviso programado nuevo. |
| B2 | Auditoría anterior 008 probada localmente. El esquema 014 añade eventos y originales inmutables para el rol técnico. Falta comprobar el servicio de destino y Storage real. |
| B3 | Se mantiene autoridad exclusiva y separación financiera. Hay membresía por sociedad para planes. Pendientes identidades reales y matriz de acceso directo. |
| B4 | Una OC ya firmada se registra con PDF y compromiso con IVA. Se conserva el flujo anterior de firmas. No hay conciliación automática de OC históricas. |
| B5 | Continúan los estados y doble cierre del proyecto anterior. El estado conciliado del lote no cierra el proyecto. |
| B6 | La gestora determina el ámbito del plan. Se conservan los roles distintos de licitante y emisora y los recordatorios privados. Falta conciliación del directorio. |
| B7 | Se conserva el motor económico anterior. El cálculo adicional delimita el lote simple. No se interpretan saldos como resultados fiscales. |
| B8 | La migración 013 previa de folios sigue sujeta a revisión de colisiones. Las nuevas claves propias no depuran los históricos. |
| B9 | Se conserva el centro de operación y la vista previa existente. Se enlazan pendientes y planes registrados en servidor. |
| B10–B15 | No se encontró una especificación versionada completa para acreditar estos seis bloques. Las pruebas transversales no demuestran su cierre. |
| B16 | Publicación pendiente de autorización, ensayo de destino y aceptación. |

### Pendientes de decisión y riesgos

1. Aprobar o ajustar los supuestos de planeación antes de usarlos para compromisos reales. En particular, unidad de capacidad, talleres compartidos, calendario, costo de flete por orden, documentación mínima, plazo de renovación y políticas de devoluciones, cancelaciones, facturación parcial y crédito. QA-D4b sobre el periodo de ROIC anualizado continúa abierto.
2. Ratificar quién puede administrar permisos económicos (QA-D5b), aprobador y firmantes por sociedad, responsables, separación de funciones y quién puede ver originales comunes y actas. Validar si se requiere limitar el acceso por proyecto dentro de una gestora. Los documentos operativos podrían contener datos sensibles aunque el servidor filtre campos económicos.
3. Decidir la conciliación entre inventarios, órdenes, proyectos y economías anteriores y los nuevos registros. El vínculo sirve para abrir y preparar el lote. No hay sincronización de los dos libros, importación de existencias anteriores ni consolidación de saldos. Evitar contabilizar dos veces un movimiento. Quedan fuera la asignación automática de inventario previo, CFDI, banca, firma electrónica y contacto externo.
4. El registro por gestora serializa escrituras y lee el estado completo. Hay un límite de desarrollo de 300 planes por gestora. Falta medir con volúmenes previstos, separar tablas si corresponde, paginar, revisar índices, depurar políticas de conservación y proteger archivos con análisis de contenido. El SHA-256 verifica integridad. No acredita autoría.
5. El repositorio público requiere revisión de configuraciones heredadas y autorización separada para cambiar visibilidad. Mantener fuera del repositorio datos, copias, sesiones, credenciales, enlaces privados y archivos de clientes.

### Publicación y reversión futuras

No publicar esta rama directamente. Antes de proponer una activación, aplicar los controles del [procedimiento de publicación y recuperación](OPERACION_INTEGRADA.md) y cerrar B16. Validar primero en un clon autorizado el modelo de identidades, políticas RLS, rol de mínimo privilegio, acceso a perfiles y proyectos, almacenamiento, aislamiento por empresa y diferencias de esquema. La migración 014 crea estructuras nuevas. La autorización técnica está separada y los scripts de laboratorio jamás deben usarse para poblar el destino.

Con aprobación específica, fijar la revisión, respaldar datos, identidades y objetos, ensayar restauración y reconciliar identificadores. Preparar una ruta autenticada que no admita selección de perfiles sintéticos. Ensayar lecturas y después escrituras autorizadas con salida externa bloqueada. Requerir aceptación por rol y sociedad, sin duplicar inventario, obligaciones ni saldos. No se ha implementado el encendido productivo.

Si aparece un acceso indebido, discrepancia o pérdida de integridad, detener la ruta, guardar los cambios posteriores al corte y volver a la versión anterior compatible. Aplicar la desactivación solo en el ámbito autorizado. Para recuperar información, restaurar en un destino separado, verificar hashes, comparar versiones y conciliar cada escritura posterior. No borrar originales ni repetir firmas, cobros o envíos.
