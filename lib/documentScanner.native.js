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

/**
 * Abre el escáner y devuelve la primera página como `{ uri, name }`, o `null` si
 * el usuario cancela. De momento se sube una sola página (el backend recibe un archivo).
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
    maxNumDocuments: 1, // Solo Android; en iOS se usa la primera página.
  });
  if (scanStatus === "cancel" || !scannedImages?.length) {
    return null;
  }
  const path = scannedImages[0];
  const uri = path.startsWith("/") ? `file://${path}` : path;
  return { uri, name: `escaneo-${Date.now()}.jpg` };
}
