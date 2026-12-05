import React, { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

import { authFetchOk, SessionExpiredError } from "../../lib/http";
import { confirm, notify } from "../../lib/notify";
import ConversionsScreenView from "../views/ConversionsScreenView";

/** Clave estable de una partitura (la del servidor, o un respaldo para datos antiguos). */
const getSheetKey = (sheet, index) =>
  sheet.sheet_key || sheet.musicxml || sheet.filename || `sheet-${index}`;

/** Nombre de descarga: el nombre de la partitura con la extensión del archivo real. */
const downloadNameFor = (sheet, filename) => {
  const base = (sheet.name || "partitura").replace(/\.[^/.]+$/, "");
  const extension = filename.match(/\.[^/.]+$/)?.[0] || "";
  return `${base}${extension}`;
};

/** Muestra el error salvo si es de sesión caducada (App.js ya vuelve al login). */
const reportError = (title, error) => {
  if (!(error instanceof SessionExpiredError)) {
    notify(title, error.message);
  }
};

/** Biblioteca de partituras convertidas: ver, descargar, reordenar y borrar. */
export default function ConversionsScreen() {
  const [conversions, setConversions] = useState([]);
  // Ruta (/uploads/sheets/...) de la imagen abierta en el modal.
  const [selectedImage, setSelectedImage] = useState(null);

  useEffect(() => {
    authFetchOk("/sheets", {}, "No se pudieron cargar las conversiones.")
      .then((response) => response.json())
      .then((data) =>
        setConversions(
          (data.sheets || []).map((sheet, index) => ({
            ...sheet,
            sheet_key: getSheetKey(sheet, index),
          }))
        )
      )
      .catch((error) => reportError("Error", error));
  }, []);

  const downloadMusicXml = useCallback(async (sheet) => {
    if (Platform.OS !== "web") {
      notify("No disponible", "Por ahora la descarga directa solo está disponible en la web.");
      return;
    }
    try {
      const response = await authFetchOk(
        `/uploads/conversions/${sheet.musicxml}`,
        {},
        "No se pudo descargar el archivo."
      );
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = downloadNameFor(sheet, sheet.musicxml);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      reportError("Error en la descarga", error);
    }
  }, []);

  const deleteSheet = useCallback(async (sheet) => {
    const sheetName = sheet.name || sheet.filename || "esta partitura";
    const accepted = await confirm(
      "Eliminar partitura",
      `¿Seguro que quieres eliminar "${sheetName}"?`,
      "Eliminar"
    );
    if (!accepted) {
      return;
    }

    // Borrado optimista: se quita de la lista y se restaura si el servidor falla.
    setConversions((previous) => previous.filter((item) => item.sheet_key !== sheet.sheet_key));
    try {
      await authFetchOk(
        `/sheets/${encodeURIComponent(sheet.sheet_key)}`,
        { method: "DELETE" },
        "No se pudo eliminar la partitura."
      );
    } catch (error) {
      setConversions((previous) => [...previous, sheet]);
      reportError("Error", error);
    }
  }, []);

  const reorderSheets = useCallback(async (nextList) => {
    setConversions(nextList);
    try {
      await authFetchOk(
        "/sheets/reorder",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sheet_keys: nextList.map((item) => item.sheet_key) }),
        },
        "No se pudo guardar el nuevo orden."
      );
    } catch (error) {
      reportError("Aviso", error);
    }
  }, []);

  return (
    <ConversionsScreenView
      conversions={conversions}
      selectedImage={selectedImage}
      onOpenImage={setSelectedImage}
      onCloseImage={() => setSelectedImage(null)}
      onDownload={downloadMusicXml}
      onDelete={deleteSheet}
      onReorder={reorderSheets}
    />
  );
}
