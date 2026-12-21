[stdout cut: the last 4000 of 29952 bytes]
l.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv', 'text/plain',
  'application/zip', 'application/x-zip-compressed',
];

/** Sube un File directamente a Storage (XML, PDF, etc.), validando tipo y tamaño.
 *  Retorna la ruta relativa o null si no pasa la validación o falla la subida. */
export async function uploadFileToStorage(path, file, maxSizeMB = 25) {
  if (!file) return null;
  if (file.size > maxSizeMB * 1024 * 1024) {
    console.warn(`[Storage] archivo excede el límite de ${maxSizeMB}MB:`, file.name);
    return null;
  }
  const tipo = file.type || '';
  if (!TIPOS_PERMITIDOS.includes(tipo)) {
    console.warn('[Storage] tipo de archivo no permitido:', tipo || '(desconocido)', file.name);
    return null;
  }
  return uploadToStorage(path, file, tipo || 'application/octet-stream');
}

/** Elimina un archivo de Storage (no falla si no existe). */
export async function deleteFromStorage(path) {
  try {
    // Extraer solo el path relativo si viene la URL completa
    const rel = path.includes('/storage/v1/') 
      ? path.split('/object/public/'+BUCKET+'/')[1] 
      : path;
    if (rel) await sb.storage.from(BUCKET).remove([rel]);
  } catch(e) { /* silencioso */ }
}

/** Dispara descarga de un archivo que puede ser base64 o URL de Storage */
export function downloadFile(dataOrUrl, filename) {
  const a = document.createElement('a');
  a.download = filename;
  a.href = dataOrUrl; // funciona para data: y https://
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// ── Almacenamiento privado: URLs firmadas temporales ──────────
// Extrae la ruta relativa dentro del bucket a partir de una URL pública o firmada
function rutaDeStorage(urlOrPath) {
  if (!urlOrPath) return null;
  if (urlOrPath.startsWith('data:')) return null; // base64, no es de storage
  // URL pública: .../object/public/<bucket>/<ruta>
  if (urlOrPath.includes('/object/public/'+BUCKET+'/')) return urlOrPath.split('/object/public/'+BUCKET+'/')[1].split('?')[0];
  // URL firmada: .../object/sign/<bucket>/<ruta>?token=...
  if (urlOrPath.includes('/object/sign/'+BUCKET+'/')) return urlOrPath.split('/object/sign/'+BUCKET+'/')[1].split('?')[0];
  // Genérico: si contiene el bucket en algún punto
  if (urlOrPath.includes('/'+BUCKET+'/')) return urlOrPath.split('/'+BUCKET+'/')[1].split('?')[0];
  // Ya es una ruta relativa (no es URL http)
  if (!urlOrPath.startsWith('http')) return urlOrPath;
  return null;
}

// Genera una URL firmada temporal (por defecto 1 hora) para un archivo privado.
// Si no es de storage (base64 o URL externa), regresa el valor tal cual (no es un
// fallo, es un passthrough legítimo). Si SÍ es de storage pero no se pudo firmar
// (Fase 0D: antes regresaba el valor original en silencio; ahora es explícito),
// regresa `null` — el llamador debe manejar ese caso (ver StorageImg, Vehicles.js).
export async function signedUrl(urlOrPath, expiresSec = 3600) {
  const rel = rutaDeStorage(urlOrPath);
  if (!rel) return urlOrPath; // base64 o URL externa: no es un storage path, no es un fallo
  try {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(decodeURIComponent(rel), expiresSec);
    if (error || !data?.signedUrl) {
      console.warn('[Storage] signedUrl error:', error?.message);
      return null;
    }
    return data.signedUrl;
  } catch(e) { console.warn('[Storage] signedUrl exception:', e.message); return null; }
}

// Abre un archivo (privado o no) en una pestaña nueva, resolviendo la URL firmada si aplica.
export async function abrirArchivo(urlOrPath) {
  if (!urlOrPath) return;
  // Para base64 y URLs externas, abrir directo
  if (urlOrPath.startsWith('data:') || (!rutaDeStorage(urlOrPath) && urlOrPath.startsWith('http'))) {
    window.open(urlOrPath, '_blank'); return;
  }
  const url = await signedUrl(urlOrPath, 3600);
  window.open(url, '_blank');
}