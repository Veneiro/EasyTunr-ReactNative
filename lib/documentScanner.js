/**
 * En web no hay escáner de documentos del sistema (ver documentScanner.native.js).
 */
export const isDocumentScannerAvailable = false;

export async function scanDocument() {
  throw new Error("El escáner de documentos solo está disponible en la app móvil.");
}
