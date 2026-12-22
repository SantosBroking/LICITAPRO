# B3 — validaciones
V-08 aprobada por Santiago: lectura y escritura de Economía para Santiago, Mauricio Moises y Luis Eduardo.
La matriz se representa solo mediante usuarios ficticios; no se modifican cuentas reales.
V-09/V-10/V-11 siguen siendo datos de reconciliación de B16: confirmar IDs de usuarios, alias históricos y cada solicitud abierta. No se altera historial ni se aprueba automáticamente.
Aprobador productivo: LP_APPROVER_USER_ID debe configurarse y verificarse contra la cuenta real, exclusivamente en el futuro gate autorizado. No se guarda el identificador real en el repositorio. Los ciclos DF-001 históricos retienen su estado; los nuevos usan la regla de aprobador único.
La llave Resend no se captura en la UI. Verificar que no existan copias legadas accesibles por otras rutas antes de release.
Pendiente: pruebas de integración real, protección transaccional concurrente del último admin, verificación de accesos directos y revisión manual de la UI.
