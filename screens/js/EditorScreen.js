import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { authFetchOk, SessionExpiredError } from "../../lib/http";
import EditorScreenView from "../views/EditorScreenView";

/**
 * Editor de una partitura de la biblioteca: carga su MusicXML vigente (la última
 * versión guardada o la salida del OMR) y guarda las correcciones como versión nueva.
 *
 * Junto al editor se muestra la imagen original, con zoom al compás seleccionado
 * (las cajas de cada compás vienen en la confianza del motor).
 *
 * Parámetros de navegación: `sheetKey` y `name`.
 */
export default function EditorScreen({ route }) {
  const { sheetKey, name } = route.params;
  const [score, setScore] = useState(null);
  const [error, setError] = useState(null);
  const [selectedMeasure, setSelectedMeasure] = useState(null);
  // Página del original que se muestra (partituras de varias páginas).
  const [pageIndex, setPageIndex] = useState(0);
  // Estado del editor (componente web): "opening" (cargando el WebView/bundle),
  // "loading" (cargando Verovio), "ready" o "error".
  const [editorStatus, setEditorStatus] = useState({ phase: "opening", message: null });
  const [openedAt] = useState(() => Date.now());
  const openLoggedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    authFetchOk(
      `/sheets/${encodeURIComponent(sheetKey)}/score`,
      {},
      "No se pudo cargar la partitura."
    )
      .then((response) => response.json())
      .then((data) => !cancelled && setScore(data))
      .catch((loadError) => {
        if (!cancelled && !(loadError instanceof SessionExpiredError)) {
          setError(loadError.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sheetKey]);

  // Acción nativa que llama el editor (componente web): devuelve el resultado en lugar de lanzar.
  const saveScore = useCallback(
    async (musicxml) => {
      try {
        const response = await authFetchOk(
          `/sheets/${encodeURIComponent(sheetKey)}/musicxml`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ musicxml }),
          },
          "No se pudo guardar la partitura."
        );
        const { version } = await response.json();
        setScore((previous) => previous && { ...previous, version });
        return { ok: true, message: `Guardada (versión ${version})` };
      } catch (saveError) {
        return { ok: false, message: saveError.message };
      }
    },
    [sheetKey]
  );

  // Eventos del editor (componente web): fase de carga y compás seleccionado.
  const handleEditorEvent = useCallback(
    async (event) => {
      switch (event?.type) {
        case "loading":
          setEditorStatus({ phase: "loading", message: null });
          break;
        case "ready":
          setEditorStatus({ phase: "ready", message: null });
          if (!openLoggedRef.current) {
            openLoggedRef.current = true;
            // Para medir la apertura en un build de producción (adb logcat / consola del navegador).
            console.info(
              `[editor] abierto en ${Date.now() - openedAt} ms ` +
                `(Verovio ${event.loadMs} ms, dibujo ${event.renderMs} ms, ${event.notes} notas)`
            );
          }
          break;
        case "error":
          setEditorStatus({ phase: "error", message: event.message });
          break;
        case "measure": {
          setSelectedMeasure(String(event.number));
          // Se pasa a la página del compás (partituras de varias páginas).
          const page = score?.confidence?.measures?.find(
            (measure) => String(measure.number) === String(event.number)
          )?.page;
          if (Number.isInteger(page)) {
            setPageIndex(page);
          }
          break;
        }
        default:
      }
    },
    [openedAt, score]
  );

  // Confianza del compás seleccionado: su caja en la imagen original y su página (si el motor las dio).
  const selectedInfo = useMemo(
    () =>
      score?.confidence?.measures?.find((measure) => String(measure.number) === selectedMeasure) ||
      null,
    [score, selectedMeasure]
  );

  const selectedBox =
    selectedInfo?.box && (selectedInfo.page ?? 0) === pageIndex ? selectedInfo.box : null;

  return (
    <EditorScreenView
      name={score?.name || name}
      score={score}
      error={error}
      onSave={saveScore}
      onEditorEvent={handleEditorEvent}
      selectedMeasure={selectedMeasure}
      selectedBox={selectedBox}
      pageIndex={pageIndex}
      onChangePage={setPageIndex}
      editorStatus={editorStatus}
      openedAt={openedAt}
    />
  );
}
