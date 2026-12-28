# LicitaPro · Operaciones de flota

Versión independiente de desarrollo. La rama `lp2027/desdecero` se inició vacía. No importa archivos, usuarios, credenciales ni registros de la aplicación anterior. Utiliza el mismo nombre comercial y el contexto de contratación de vehículos. Las ramas existentes siguen siendo la referencia histórica. No fusionar ni publicar directamente.

## Qué probar

En la aplicación privada, abrir **Operaciones** con la sociedad Broking y el perfil ficticio de Dirección. Las fechas de la semilla se calculan al preparar el laboratorio. Al transcurrir los días o registrar acciones, la disponibilidad, las alertas y los cálculos vivos cambian.

| Decisión | Recorrido | Resultado en la base de aceptación inicial |
|---|---|---|
| Cuánto comprar y a quién | Pickups de supervisión → Suministro | De ocho solicitadas, dos pueden cubrirse con patio. Para seis, la combinación de cuatro y dos cuesta $3,056,480 MXN con flete. Comprar las seis al único proveedor que puede atender todo a tiempo cuesta $3,152,380. El ahorro potencial es $95,900. |
| Si conviene aceptar otra operación | Ambulancias urbanas → Probar carga del taller | Con seis puestos, añadir cinco ambulancias retrasa una unidad de Reparto de última milla. Con siete puestos se proyecta que todas las unidades lleguen a tiempo. Los dos cálculos quedaron guardados en Agenda → Taller en la instancia de aceptación. |
| Qué se puede entregar | Transporte de personal → Taller y entrega | Tres unidades listas y una pendiente. El taller presentó el expediente. Revisar con un perfil distinto. Seleccionar solo los VIN incluidos en el acta. |
| Qué falta para cobrar | Patrullas municipales → Finanzas | El abono mantiene abierto el remanente. Registrar una nueva promesa conserva el vencimiento original. Un contrarregistro motivado reabre el saldo. |
| Cuánto capital hace falta | Tesorería | Con un millón de pesos iniciales y 14 días de demora, el déficit máximo calculado sobre las obligaciones del ejemplo sube de $10,205,330 a $14,152,130. Es una simulación interna sin efectos contables ni bancarios. |

Los precios y ahorros son ficticios. La propuesta de suministro compara solo las compras para las unidades restantes. No valora el costo histórico de las unidades de patio. La elección de proveedor y la vinculación de una orden externa siguen siendo humanas.

### Captura de partidas

**Operaciones → Nueva operación** abre el editor. La ruta directa es `/nuevo#Partidas` y se puede abrir la pestaña Equipo en `/nuevo#Partidas//Equipo`. Cada partida representa un grupo de vehículos con el mismo equipo. P1 se abre activa y P2 a P5 están disponibles. Se pueden cotizar grupos distintos del mismo modelo. **Duplicar** crea una copia independiente con su equipo. **+ Partida** ocupa el primer espacio vacío o añade otro. Desmarcar una partida la excluye de la venta, del suministro y del taller. Sus datos quedan guardados para recuperarla. Solo se puede quitar la última si está inactiva.

- En **Datos comerciales** se pueden editar el folio, la agencia, el destinatario, el vendedor y el correo. El folio es único por sociedad.
- En **Vehículo** se puede capturar la ficha a mano o elegirla del catálogo. Las ilustraciones corresponden a la clase de vehículo. Los precios son de prueba. El catálogo incluye fichas guardadas en esa sociedad. La captura de precios utiliza costo unitario y venta unitaria con IVA. La compatibilidad de patio se define por clase y clave de ficha.
- En **Equipo → Catálogo** se buscan artículos por nombre, clave o categoría. Se pueden añadir seguidos, agregar en bloque los resultados filtrados o limitar la vista a existencias positivas. Cada selección empieza con una pieza por vehículo. En **Selección** se ajustan cantidades, costos e IVA y también se puede hacer una captura manual. El equipo puede copiarse a las partidas activas que aún no tengan conceptos. La venta unitaria se mantiene fija.
- **Inventario → Equipo** muestra el catálogo de la sociedad. Los 68 conceptos iniciales conservan nombres y claves del catálogo anterior. Los costos y saldos de apertura son ficticios. Dirección y Compras pueden dar de alta artículos y registrar entradas o salidas con motivo. Las existencias se calculan con la apertura y los movimientos de la bitácora de esa sociedad. El cotizador compara las existencias al momento de la lectura con la suma de piezas de todas las partidas activas por clave. Cotizar no reserva ni descuenta piezas. Los servicios y conceptos manuales sin clave quedan fuera de ese cálculo.
- En **Resumen** se comprueban cantidades, costos, utilidad bruta y venta con IVA. La venta se captura por unidad con IVA. Los métodos anteriores siguen disponibles para leer cotizaciones guardadas. Al editar costo, cantidad, equipo o venta, se utiliza el importe unitario mostrado, redondeado a centavos. El servidor recalcula los importes al guardar, aplica el IVA de venta del 16 % y reparte las diferencias de redondeo entre las actas parciales.
- Dirección y Compras pueden volver a **Editar partidas** desde el resumen mientras se evalúa la operación. Un cambio de ficha o la desactivación excluye las ofertas anteriores de las recomendaciones. Al registrar el fallo o descartar la operación queda cerrada la edición.

### Recorrido completo

1. Crear una operación con dos partidas de la misma clase o de clases distintas, sus cantidades, fichas técnicas, costos, precios con IVA y días en taller. Elegir el plazo de crédito, responsable y fecha comprometida. La etapa se calcula a partir de registros y saldos. No es posible arrastrar una tarjeta para saltarse controles.
2. Comparar cotizaciones en Suministro. La elegibilidad depende de la llegada antes de la fecha límite de preparación y la vigencia. Revisar el efecto sobre otros lotes en Agenda. Guardar una comparación no reserva recursos.
3. Dirección puede registrar el fallo recibido o descartar la oportunidad con motivo. Para probar los formularios hay una opción explícita de PDF ficticio. En esta aplicación no hay firma electrónica, envío de órdenes ni contactos a terceros.
4. Reservar los VIN libres que correspondan exactamente a la clase y la ficha. Para el resto, vincular una OC firmada por cada oferta elegida. La recomendación se recalcula al registrar cada orden. Ingresar una lista de VIN. Una devolución a proveedor reabre la cantidad pendiente de la orden y conserva el VIN original. Una unidad de patio puede liberarse antes de entregarla.
5. Registrar inspección y cargar expediente. Desde el avatar, cambiar al perfil ficticio de Finanzas o Dirección para una revisión independiente. Otra versión vigente ya aceptada puede seguir cubriendo la entrega. Cambiar a Dirección o Taller y registrar una o varias entregas parciales con actas. La suma del acta se deriva de los precios de los VIN entregados.
6. Registrar por cada acta una factura emitida hoy, sus promesas y abonos. Registrar los pagos externos contra cada orden. Los movimientos no transfieren fondos. Las operaciones conciliadas aparecen en Filtros → Cerradas y descartadas. Una corrección motivada conserva el asiento anterior.
7. Actualizar en otra sesión para confirmar persistencia. Revisar Actividad, descargar los PDF autorizados y contrastar revisiones. La reserva de existencias y la aparición en Agenda no otorgan privilegios.

## Implementación

- React, Vite, Inter, Lucide y escenas vectoriales propias. El cliente utiliza el único endpoint privado `POST /lab`. El servidor entrega una lista explícita de recursos compilados y no necesita servicios de terceros durante el uso.
- PostgreSQL separado mediante socket Unix local, sin TCP. La capa `api/service.mjs` valida actor, autoridad, empresa, revisión, deduplicación, fechas, referencias, cantidades, archivos y límites antes de confirmar una transacción. Un bloqueo de la sociedad serializa las mutaciones. El mismo UUID con idéntico comando y actor se reconoce como reintento. Un conflicto de revisión exige recargar. Las consultas de lectura emplean una instantánea consistente.
- En `sql/001.sql`, `sql/002.sql` y `sql/003.sql` se crean relaciones, claves, políticas RLS y restricciones. La tercera migración numera las partidas existentes por su orden anterior y mantiene sus identificadores e importes. El rol técnico no administra perfiles. RLS depende del contexto asignado por el servidor, por lo que dicho rol debe permanecer privado. El identificador VIN es único en el laboratorio. Archivos, bitácora y simulaciones son de inserción. La descarga comprueba SHA-256. La hora del evento es la de servidor y el calendario de negocio se calcula para Ciudad de México.
- `src/domain.js` resuelve la combinación de proveedores mediante programación dinámica con cantidades acotadas. Se maximiza la cobertura y se minimiza el costo entre combinaciones que cubren esa cantidad. Un flete fijo por cotización usada. El cálculo es por partida. No incorpora descuentos globales ni fletes compartidos.
- `src/workshop.js` compara la cartera vigente con la incorporación de una oferta. Reparte las existencias libres sin repetirlas, primero entre contratos y después en la operación hipotética. Ordena las unidades disponibles por fecha límite y asigna el primer puesto libre. Cada unidad ocupa un puesto durante días naturales completos sin interrupción. Se distinguen las llegadas estimadas y las cantidades sin proveedor. Es una heurística de planeación, sin reserva en firme ni garantía de plazo óptimo.
- El flujo de caja solo incluye saldos vigentes de órdenes y facturas. Toma la fecha de promesa o vencimiento, actualiza vencidos a hoy, retrasa los ingresos abiertos en el escenario y aplica egresos antes de ingresos el mismo día. El máximo déficit incluye los mínimos intradía. El gráfico refleja el saldo al cierre de cada fecha.

## Ejecución aislada

Requiere Node 24, PostgreSQL 16 con `initdb`, `pg_isready` y `pg_ctl` en PATH o en el directorio indicado por `PG_BIN`, y Chromium en `/usr/bin/chromium` para las pruebas. Usar una máquina privada, una ruta corta sin espacios, sin variables de producción ni DATABASE_URL. El proceso se ejecuta con un usuario sin privilegios. La autenticación por confianza queda limitada al socket privado en `.lab`. No exponer la máquina ni el selector al público.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run setup
npm run build
npm start
```

Abrir la ruta `/nuevo` en el puerto 3000 de la máquina privada. `npm run setup` prepara la base `fleet_lab`. La semilla inicial solo se ejecuta en sociedades sin revisiones. El entorno inicia PostgreSQL si el clúster local preparado está detenido. El proceso de la aplicación no ejecuta migraciones al atender peticiones.

Para las pruebas aisladas, preparar `fleet_test` por separado. El servidor del navegador de pruebas escucha únicamente en el puerto de bucle local 3021.

```sh
node --input-type=module -e "import {setup,seed} from './api/setup.mjs'; await setup('fleet_test'); await seed('fleet_test')"
npm test
node api/server.mjs --test
```

En otra terminal de la misma carpeta, ejecutar en secuencia `node test/partidas.browser.mjs`, `node test/equipment.browser.mjs` y `node test/browser.mjs`. Los ejercicios generan registros nuevos con identificadores ficticios. La prueba de selección de proveedores espera los precios y fechas iniciales de la semilla. Al repetir en fechas posteriores utilizar un laboratorio nuevo.

### Evidencia de aceptación

- Pruebas SQL y de negocio sobre fichas, idempotencia, permisos, sesión nueva, rechazo de duplicados y sobrepagos, dos operaciones en competencia por los mismos VIN, revisión por otra persona, caducidad, actas parciales de distintas partidas, correcciones y conciliación.
- Navegador en 1440, 1180, 1045, 900, 768, 390 y 320 px. Flujo de una operación nueva con dos partidas, dos órdenes, verificación por un segundo perfil, facturación, abono, descarga desde otra sesión, liquidación y escenarios de caja y taller. Comprobación de interfaz restringida para taller.
- En el laboratorio de aceptación se restauró una copia en otra base del mismo clúster. Coincidieron las huellas de filas ordenadas de 14 tablas, incluidos 92 eventos y 23 PDF con SHA-256 verificado. Se ensayó el cierre de acceso en esa copia y se reaplicaron ambos archivos SQL sin reactivar perfiles.

## Seguridad y decisiones pendientes

**El selector de perfiles es una simulación.** Quien tiene acceso al preview privado puede elegir las identidades ficticias habilitadas para la sociedad. Dirección registra adjudicaciones y órdenes vinculantes. Compras prepara ofertas y recepciones, con lectura económica. Taller opera existencias y entregas sin importes. Finanzas revisa expedientes y registra pagos y cobros. Consulta tiene lectura operativa. Las acciones individuales se controlan en `api/read.mjs` y `api/service.mjs`. Las matrices y facultades de este laboratorio no se han otorgado a cuentas reales.

El conector `api/adapter.mjs` requiere un verificador inyectado y una etapa aislada. Se ensayó con identidad simulada. Siguen pendientes la autenticación real, el mapeo de usuarios y las facultades aprobadas, pruebas de acceso directo y una revisión de privacidad y conservación de documentos. Los PDF tienen controles básicos de tamaño, cabecera, final e integridad. No hay análisis antimalware, validación fiscal ni dictamen jurídico. El identificador de ficha técnica es una clave declarada, sin homologación automática. Las referencias de inventario de prueba admiten VIN sintéticos.

Se permiten hasta 40 partidas por operación, con 150 unidades y 60 conceptos de equipo por partida. La fecha de preparación sirve para estimar riesgos y la confirmación efectiva la registra el personal. Antes de un piloto deben decidirse calendarios, uso prioritario de existencias, compatibilidad de fichas, aceptación de entregas parciales, documentos obligatorios, tratamiento de notas de crédito y visibilidad por operación. La cartera y la bitácora se cargan completas y necesitan pruebas de volumen y paginación. Las vistas se actualizan al registrar o recargar. No hay sincronización automática con la aplicación anterior, importación histórica ni consolidación entre empresas.

No se publica en producción. El adaptador y el inicio local se mantienen separados. Una promoción futura requiere autorización expresa, revisión independiente, conciliación con los sistemas vigentes, ensayos de recuperación en destino, copia de seguridad verificada y una ruta autenticada sin selector de perfiles.

### Respaldo y retirada en desarrollo

Con las escrituras detenidas, crear un volcado privado en formato personalizado mediante `pg_dump -Fc` sobre `fleet_lab`. Restaurar con `pg_restore --exit-on-error` en una base vacía independiente con el rol de servicio disponible. Comparar recuentos, huellas de filas ordenadas, referencias, permisos y originales antes de habilitar el acceso. No guardar respaldos en Git.

Para volver a una compilación anterior al editor de partidas, detener las escrituras, respaldar el estado actual y usar la compilación anterior con una copia independiente de su base previa a `003.sql`. Conservar intacta la base actual para conciliar cualquier captura posterior. La aplicación anterior de otra rama utiliza su propia base independiente. Si además se requiere inhabilitar el laboratorio, detener las sesiones técnicas y aplicar `sql/disable.sql` solo a la base deseada y con copia verificada. Se desactivan empresas y membresías, se retira acceso técnico y se conservan originales y eventos. La reactivación requiere revisión específica. Nunca aplicar estos scripts al servicio productivo.
