/**
 * Escáner de documentos del sistema (ML Kit en Android, VisionKit en iOS):
 * recorta y endereza la partitura antes de subirla.
 *
 * Solo existe en una development build. En Expo Go el módulo nativo no está, y la
 * librería lanza un error al importarla, así que se comprueba antes de cargarla.
 */
import { TurboModuleRegistry } from "react-native";
import * as ImagePicker from "expo-image-picker";

const scanner = TurboModuleRegistry.get("DocumentScanner")
  ? require("react-native-document-scanner-plugin").default
  : null;

/** Indica si el escáner está disponible en esta build. */
export const isDocumentScannerAvailable = scanner !== null;

/** Páginas que se pueden escanear de una vez (el backend convierte como máximo 20). */
const MAX_PAGES = 20;

/**
 * Abre el escáner y devuelve las páginas escaneadas, en orden, como
 * `[{ uri, name }]`, o `null` si el usuario cancela. Se suben juntas y el
 * backend las convierte como una sola partitura.
 */
export async function scanDocument() {
  if (!scanner) {
    throw new Error("El escáner de documentos no está disponible en esta versión de la app.");
  }
  // expo-image-picker declara el permiso de cámara en Android, y entonces el
  // escáner también lo exige aunque ML Kit no lo necesite por sí mismo.
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== "granted") {
    throw new Error("Necesitamos permiso para usar la cámara.");
  }

  const { scannedImages, status: scanStatus } = await scanner.scanDocument({
    croppedImageQuality: 100,
    maxNumDocuments: MAX_PAGES, // Solo Android; en iOS no hay límite.
  });
  if (scanStatus === "cancel" || !scannedImages?.length) {
    return null;
  }
  const stamp = Date.now();
  return scannedImages.slice(0, MAX_PAGES).map((path, index) => ({
    uri: path.startsWith("/") ? `file://${path}` : path,
    name: `escaneo-${stamp}-${index + 1}.jpg`,
  }));
}
