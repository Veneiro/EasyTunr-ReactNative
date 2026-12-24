/**
 * Formatos de exportación de una partitura (los genera el servidor:
 * `GET /sheets/<clave>/export/<formato>`).
 */

/** En el orden en que se ofrecen. `uti` es el tipo de archivo que pide iOS al compartir. */
export const EXPORT_FORMATS = [
  {
    format: "pdf",
    label: "PDF",
    description: "Para imprimir o leer en el atril",
    extension: ".pdf",
    mimeType: "application/pdf",
    uti: "com.adobe.pdf",
  },
  {
    format: "midi",
    label: "MIDI",
    description: "Para escucharla o abrirla en un secuenciador",
    extension: ".mid",
    mimeType: "audio/midi",
    uti: "public.midi-audio",
  },
  {
    format: "musicxml",
    label: "MusicXML",
    description: "Para seguir editándola en MuseScore, Finale, Sibelius…",
    extension: ".musicxml",
    mimeType: "application/vnd.recordare.musicxml+xml",
    uti: "public.xml",
  },
];

/** Datos del formato `format`; lanza si no existe. */
export function exportFormat(format) {
  const info = EXPORT_FORMATS.find((item) => item.format === format);
  if (!info) {
    throw new Error(`Formato de exportación desconocido: ${format}`);
  }
  return info;
}

/** Ruta de la API que exporta la versión vigente de la partitura. */
export const exportPath = (sheetKey, format) =>
  `/sheets/${encodeURIComponent(sheetKey)}/export/${encodeURIComponent(format)}`;

/**
 * Nombre del archivo exportado: el de la partitura sin su extensión (suele ser
 * el de la foto o el PDF subido) y sin caracteres que no admiten los sistemas
 * de archivos, más la extensión del formato.
 */
export function exportFileName(name, format) {
  const base = String(name || "")
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .trim();
  return `${base || "partitura"}${exportFormat(format).extension}`;
}
