import React, { useCallback, useMemo, useState } from "react";

import { authFetchOk, SessionExpiredError } from "../../lib/http";
import { confirm, notify } from "../../lib/notify";
import { countSheets, filterSheets, sheetName, thumbnailPath } from "../../lib/sheetInfo";
import useScoreExport from "../../lib/useScoreExport";
import useSheets from "../../lib/useSheets";
import ConversionsScreenView from "../views/ConversionsScreenView";

/** Muestra el error salvo si es de sesión caducada (App.js ya vuelve al login). */
const reportError = (title, error) => {
  if (!(error instanceof SessionExpiredError)) {
    notify(title, error.message);
  }
};

/**
 * Biblioteca de partituras convertidas: buscar, filtrar, abrir en el editor,
 * exportar, ver el original, reordenar (arrastrando) y borrar.
 */
export default function ConversionsScreen({ navigation }) {
  const { sheets, setSheets, loading, error } = useSheets();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  // Ruta de la imagen abierta en el visor, y partitura con el panel de acciones abierto.
  const [selectedImage, setSelectedImage] = useState(null);
  const [actionsFor, setActionsFor] = useState(null);
  const { openExport, exportSheet, busyFormat, menuProps: exportMenu } = useScoreExport();

  const visible = useMemo(() => filterSheets(sheets, { query, filter }), [sheets, query, filter]);
  // Reordenar una lista filtrada no tendría un significado claro: solo con la lista completa.
  const canReorder = filter === "all" && query.trim() === "";

  const openEditor = useCallback(
    (sheet) => {
      setActionsFor(null);
      navigation.navigate("Editor", { sheetKey: sheet.sheet_key, name: sheetName(sheet) });
    },
    [navigation]
  );

  const exportTarget = (sheet) => ({ sheetKey: sheet.sheet_key, name: sheetName(sheet) });

  const deleteSheet = useCallback(
    async (sheet) => {
      const accepted = await confirm(
        "Eliminar partitura",
        `¿Seguro que quieres eliminar «${sheetName(sheet)}»? Se borran también sus archivos y sus versiones corregidas.`,
        "Eliminar"
      );
      if (!accepted) {
        return;
      }
      setActionsFor(null);
      // Borrado optimista: se quita de la lista y se restaura si el servidor falla.
      setSheets((previous) => previous.filter((item) => item.sheet_key !== sheet.sheet_key));
      try {
        await authFetchOk(
          `/sheets/${encodeURIComponent(sheet.sheet_key)}`,
          { method: "DELETE" },
          "No se pudo eliminar la partitura."
        );
      } catch (deleteError) {
        setSheets((previous) => [...previous, sheet]);
        reportError("Error", deleteError);
      }
    },
    [setSheets]
  );

  const reorderSheets = useCallback(
    async (nextList) => {
      setSheets(nextList);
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
      } catch (reorderError) {
        reportError("Aviso", reorderError);
      }
    },
    [setSheets]
  );

  return (
    <ConversionsScreenView
      sheets={visible}
      counts={countSheets(sheets)}
      loading={loading}
      error={error}
      query={query}
      onQueryChange={setQuery}
      filter={filter}
      onFilterChange={setFilter}
      canReorder={canReorder}
      onReorder={reorderSheets}
      onEdit={openEditor}
      onExport={(sheet) => openExport(exportTarget(sheet))}
      exportMenu={exportMenu}
      actionsFor={actionsFor}
      onOpenActions={setActionsFor}
      onCloseActions={() => setActionsFor(null)}
      onExportFormat={(format) =>
        exportSheet(exportTarget(actionsFor), format, () => setActionsFor(null))
      }
      busyFormat={busyFormat}
      onViewOriginal={() => {
        const image = thumbnailPath(actionsFor);
        setActionsFor(null);
        setSelectedImage(image);
      }}
      onDelete={() => deleteSheet(actionsFor)}
      selectedImage={selectedImage}
      onOpenImage={setSelectedImage}
      onCloseImage={() => setSelectedImage(null)}
      onNewConversion={() => navigation.navigate("Photo")}
    />
  );
}
