/**
 * Estado de la exportación de partituras (biblioteca y editor).
 *
 * - `openExport({ sheetKey, name })` abre el menú de formatos (ExportMenu); al
 *   elegir uno se descarga con el menú abierto (indicador de carga), se cierra y
 *   se entrega (descarga en web, menú de compartir en el móvil).
 * - `exportSheet({ sheetKey, name }, format)` exporta directamente, para quien ya
 *   muestra los formatos (el panel de acciones de la biblioteca); `onDone` se llama
 *   antes de entregar el archivo, para cerrar ese panel.
 */
import { useCallback, useState } from "react";
import { Platform } from "react-native";

import { deliverExport, fetchExport } from "./exportScore";
import { SessionExpiredError } from "./http";
import { notify } from "./notify";

// En iOS el menú de compartir no se abre hasta que termina de cerrarse el modal.
const MODAL_CLOSE_MS = 350;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function useScoreExport() {
  // Partitura del menú abierto ({ sheetKey, name }) o null.
  const [target, setTarget] = useState(null);
  // Formato que se está exportando (para el indicador) o null.
  const [busyFormat, setBusyFormat] = useState(null);

  const openExport = useCallback((sheet) => setTarget(sheet), []);

  const closeExport = useCallback(() => {
    if (!busyFormat) setTarget(null);
  }, [busyFormat]);

  const exportSheet = useCallback(
    async (sheet, format, onDone) => {
      if (!sheet || busyFormat) return;
      setBusyFormat(format);
      try {
        const exported = await fetchExport({ ...sheet, format });
        onDone?.();
        if (Platform.OS !== "web") await wait(MODAL_CLOSE_MS);
        await deliverExport(exported);
      } catch (error) {
        if (!(error instanceof SessionExpiredError)) {
          notify("No se pudo exportar", error.message);
        }
      } finally {
        setBusyFormat(null);
      }
    },
    [busyFormat]
  );

  const chooseFormat = useCallback(
    (format) => exportSheet(target, format, () => setTarget(null)),
    [exportSheet, target]
  );

  return {
    openExport,
    exportSheet,
    busyFormat,
    menuProps: {
      visible: Boolean(target),
      name: target?.name,
      busyFormat,
      onSelect: chooseFormat,
      onClose: closeExport,
    },
  };
}
