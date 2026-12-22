# B4 — candidato parcial
Nuevas OC: IVA explícito por partida, desglose en centavos, estado canónico y transiciones auditables. No alterar OC históricas sin V01–V03. El caso Hilux de 620900 conserva total 620900.
Pendiente antes del gate: integrar firma y sustitución en Firmas/Inbox, revisar permisos y sanitización de nuevos campos, reconciliar Economía y obligaciones históricas, validar casos reales V01–V03, verificar UI. No publicar ni fusionar todavía.

Candidato 2: Firmas lee OC V2, exige PDF firmado y firmante autorizado, permite devolver, archivar y conservar documento; vínculo de sustitución validado por replay. En B16 configurar LP_OC_SIGNER_IDS con los tres IDs reales validados, sin introducirlos al repositorio. Falta validar persistencia, permisos de Storage, estado histórico y total económico legado. No se autoriza aplicar nada a Production.

Candidato 3: Economía excluye OC canceladas/sustituidas/no confirmadas del compromiso y no calcula utilidad o CxP dependiente de órdenes históricas pendientes. Fixtures sintéticos de reglas previas declaran su base y estado explícitos; no se modifica ningún registro real.

Candidato 4: vista de revisión admin agrupada, comparación nominal, proyección única de pendientes OC, prueba de navegador de firma y comprobación de evidencia demo. No recalcular históricos. La prueba de navegador usa un documento sintético, no demuestra firma digital ni restauración real de Storage. V01–V03 siguen pendientes de datos y autorización. SQL/Storage productivos requieren validación futura antes de B16.

Candidato 5: edición de borrador por creador; guardia SQL 010 y reversión para bloquear vías directas, confirmar existencia del PDF y proteger Storage mediante políticas restrictivas. El shim de Storage es CI exclusivamente. Antes de B16, verificar estructura y políticas reales, capacidad de firmante LP_OC_SIGNER_IDS, acceso al PDF original y resultado de restauración; nunca aplicar a Production sin autorización.
