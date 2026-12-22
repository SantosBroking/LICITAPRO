# LP-V2 / B2 — bitácora
- Preview: registro central en el almacenamiento simulado; nunca datos reales.
- B16: aplicar SQL 008 solo tras autorización explícita, nuevo respaldo, revisión de esquema y pruebas locales. El trigger escribe en la misma transacción. El historial legacy se conserva. Reversa: deshabilitar triggers y neutralizar políticas nuevas, sin eliminar filas.
- Los endpoints de escritura existentes envían la identidad comprobada de Auth al trigger exclusivamente con la credencial de servidor; el cliente autenticado no puede sustituir su identidad mediante cabeceras. Escrituras de mantenimiento sin actor verificable quedan marcadas como no identificadas, no atribuidas falsamente.
- Las escrituras de cambios en permisos, proyectos, vehículos, empresas, configuración, snapshots financieros e Inbox quedan auditadas. Los futuros bloques deben añadir cobertura para nuevas tablas y operaciones al activarlas; documentos físicos en Storage necesitan verificación adicional de metadatos antes de B16.
- Motivo faltante queda explícitamente indicado, no se inventa. B3–B14 deben exigir motivo cuando la regla de negocio lo requiera.
- Los registros históricos de prueba se marcan por lista validada en B12/B16, no por inferencia ni borrado.
- Las credenciales y el contenido binario se omiten; administradores sin lectura económica reciben solo metadata. El modo demo no es una frontera de seguridad para datos reales.
- Activar el trigger antes del nuevo frontend para no perder eventos; comprobar actor, antes/después, acceso, reversa y persistencia con pruebas aisladas. La validación de despliegue, Storage, perfiles y datos reales es gate de B16.
