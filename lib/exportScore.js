/**
 * Exportación en web: se descarga el archivo que genera el servidor.
 *
 * Va en dos pasos (como en nativo, ver exportScore.native.js): `fetchExport`
 * pide el archivo y `deliverExport` lo entrega al usuario.
 */
import { exportFileName, exportPath } from "./exportFormats";
import { authFetchOk } from "./http";

/** Pide al servidor la partitura en `format`. Devuelve lo que necesita `deliverExport`. */
export async function fetchExport({ sheetKey, name, format }) {
  const response = await authFetchOk(
    exportPath(sheetKey, format),
    {},
    "No se pudo exportar la partitura."
  );
  return { blob: await response.blob(), fileName: exportFileName(name, format) };
}

/** Descarga el archivo con el nombre de la partitura. */
export async function deliverExport({ blob, fileName }) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
