/**
 * Añade un archivo local a un FormData para subirlo.
 *
 * Desde el SDK 56 el `fetch` global es el de Expo, que no acepta el formato de
 * React Native (`{ uri, name, type }`): hay que pasar un Blob. `File` de
 * expo-file-system implementa Blob y lee el archivo desde su URI.
 *
 * @param {FormData} formData
 * @param {string} field Nombre del campo del formulario.
 * @param {{ uri: string }} source Archivo seleccionado (el nombre y el tipo salen de la URI).
 */
import { File } from "expo-file-system";

export function appendFile(formData, field, source) {
  formData.append(field, new File(source.uri));
}
