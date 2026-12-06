/**
 * Exportación en el móvil: el archivo se guarda en la caché de la app y se abre
 * el menú de compartir del sistema (guardar en Archivos, enviar por WhatsApp o
 * correo, abrir en otra app…).
 *
 * Va en dos pasos para que la pantalla pueda cerrar su menú entre medias: en
 * iOS no se puede abrir el menú de compartir mientras hay un modal en pantalla.
 */
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { exportFileName, exportFormat, exportPath } from "./exportFormats";
import { authFetchOk } from "./http";

/** Descarga la partitura en `format` a la caché. Devuelve lo que necesita `deliverExport`. */
export async function fetchExport({ sheetKey, name, format }) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Este dispositivo no permite compartir archivos.");
  }
  const response = await authFetchOk(
    exportPath(sheetKey, format),
    {},
    "No se pudo exportar la partitura."
  );
  const bytes = new Uint8Array(await response.arrayBuffer());
  const file = new File(Paths.cache, exportFileName(name, format));
  file.create({ overwrite: true });
  await file.write(bytes);
  return { uri: file.uri, format };
}

/** Abre el menú de compartir con el archivo descargado. */
export async function deliverExport({ uri, format }) {
  const info = exportFormat(format);
  await Sharing.shareAsync(uri, {
    mimeType: info.mimeType,
    UTI: info.uti,
    dialogTitle: `Exportar ${info.label}`,
  });
}
