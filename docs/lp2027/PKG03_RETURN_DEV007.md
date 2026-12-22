# LP-2027-PKG-03 — RETURN CARD DEV-007

## Estado

**LP-2027-DEV-007 COMPLETADA — EXPEDIENTE COMO CAPA DE CONTROL SOBRE DOCUMENTOS EXISTENTES — SIN SEGUNDA BASE DOCUMENTAL — DRIVE SOLO EN FIXTURES — SIN MIGRACIONES REMOTAS — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA**

Persistencia productiva: `LP2027_DOCS_PERSISTENCE=false`.

## A. Diagnóstico

### A1. Fuentes existentes

| Fuente | Dónde vive | Lectura / escritura actual | Resultado |
|---|---|---|---|
| Documentos de proyecto | `project.docs[]` | según rol existente; subida por herramientas heredadas | 9 referencias productivas al diagnóstico; 8 Bases y 1 Fallo |
| Storage | bucket privado `licitapro` vía `uploadFileToStorage` | herramienta existente | fuente principal de archivos de proyecto |
| Base64 heredado | `project.docs` cuando `fileUrl/fileData` es data URL | legacy | 0 referencias detectadas en conteo agregado productivo |
| Salud documental | `computeDocumentHealth` | lectura determinista | se reutiliza; matriz no modificada |
| Empresa | `company.baseDocs[]` | Empresas | `expirationDate` existe; producción no contiene filas de companies en la tabla consultada |
| Vehículos | `facturaAgencia`, `facturaIntermedia`, `facturaEquipo`, `facturaGobierno`, `actaEntrega` | permisos existentes | se referencian, no se copian |
| Firmas | `project.firmas[]` + Inbox `firma_documento` | flujo heredado | sin cambios |
| OC | `printOrdenCompra` + estado/evidencia existente | flujo heredado | sin cambios |
| Recepciones | PKG-02 Preview | Preview | evidencia referenciable |
| Drive | no existe integración productiva en código | n/a | solo fixtures; Google APIs bloqueadas explícitamente en Preview |

Conteos productivos de solo lectura: 35 proyectos; 9 documentos en `project.docs[]`; 0 documentos base64 detectados; 0 extensiones sensibles `.key/.req/.pfx/.p12` detectadas. No se listó ni abrió ningún archivo sensible.

### A2. Correspondencia de etapas

La correspondencia es exclusivamente de presentación:
1. Comercial y licitación.
2. Contratación.
3. Garantías y fianzas.
4. Abastecimiento.
5. Ejecución.
6. Entregas.
7. Facturación y cobranza.
8. Cierre documental.
9. Sin etapa para categorías sin correspondencia.

No se reescribe `category` ni se transforman registros históricos.

### A3. Seguridad

- Referencias nuevas a `.key`, `.req`, `.pfx`, `.p12` y nombres sensibles se rechazan.
- Referencias sensibles existentes se marcan inaccesibles y no obtienen `openUrl`.
- `googleapis.com` y subdominios quedan explícitamente bloqueados por `network_guard`.
- No hubo llamada a Google Drive productivo.
- Toda escritura nueva de requisitos/vínculos permanece admin-only en propuesta/Preview.

## B. Implementación

### Contratos y código
- `src/lib/docs_contracts2027.js`
- `src/lib/doc_sources2027.js`
- `src/lib/doc_requirements2027.js`
- `src/lib/dossier2027.js`
- `src/views/Dossier2027.js`
- `src/views/CorporateDocs2027.js`
- `src/demo/fixtures_docs2027.js`
- `api/_lib/documents2027.js`

### Persistencia propuesta
- `sql/lp2027/006_documents_up.sql`
- `sql/lp2027/006_documents_down.sql`
- `sql/lp2027/test_006_documents.sql`

`doc_links` permite N:M sin copiar archivo. `doc_requirements` registra cambios como filas append-only. UPDATE/DELETE quedan bloqueados por trigger. `validado` exige responsable/fecha, `vencido` exige vigencia verificable y `no_aplicable` exige motivo/usuario.

### Superficie
- Expediente por etapas, documentos y requisitos.
- “Qué falta / revisar” y responsable.
- Enlace inaccesible visible como tal.
- Archivo sensible visible solo como referencia bloqueada.
- Expediente corporativo por sociedad.
- Marca de Corporate Office: manifiesto ficticio solo en Preview; producción = “no registrado”.
- Poderes: **“Documentación de representación identificada”**; nunca se afirma facultad vigente ni capacidad de firma.
- Herramientas Documentos/Firmas heredadas siguen debajo sin sustitución.

## C. Real / simulado

**Real preservado:** project.docs, Storage, baseDocs, expirationDate, facturas/actas por vehículo, firmas, PDF OC, document_health.

**Simulado Preview:** Drive fileId, accesibilidad rota, manifiesto Corporate Office, requisitos y vínculos nuevos.

**Productivo inactivo:** migración 006 no aplicada remotamente; manejador detrás de `LP2027_DOCS_PERSISTENCE=false`.

## D. Pruebas

- CI acumulativo: escenario 007 incluido en `fixtures_pkg03.test.js`.
- db-ci 006: SUCCESS en ciclo up/invariantes/down/reaplicación.
- Google APIs: prueba explícita de aislamiento.
- Escenarios 1–9, 15–17 cubren etapas, localizado≠validado, vigencia, no aplicable, N:M, enlace roto, llave privada, poderes, empleado, legacy e iPhone.

## E. Brechas / decisiones

P03-01 a P03-05 permanecen pendientes. Storage vs Drive permanece pendiente. Corporate Office conserva la curación. Ninguna interpretación jurídica fue introducida.

## Cierre

**LP-2027-DEV-007 COMPLETADA — EXPEDIENTE COMO CAPA DE CONTROL SOBRE DOCUMENTOS EXISTENTES — SIN SEGUNDA BASE DOCUMENTAL — DRIVE SOLO EN FIXTURES — SIN MIGRACIONES REMOTAS — INTEGRACIÓN PRODUCTIVA NO AUTORIZADA**

## F. Verificación acumulativa final

- Head acumulativo verificado: `e3a6909b123cf6824b83931036913e5acb2aeb9b` antes de este cierre documental.
- CI aislado acumulativo: **SUCCESS**.
- DB-CI acumulativo: **SUCCESS**.
- PR #5: **OPEN / DRAFT / NOT MERGED**.
- Funciones serverless top-level: **10**.
- main y Production permanecen en `f163c41821d88aae2ea417dc76fddcd27fbeeeda`.
- Drive productivo no fue leído ni modificado.
- Migración 006 sigue siendo propuesta/CI; no se ejecutó remotamente.
