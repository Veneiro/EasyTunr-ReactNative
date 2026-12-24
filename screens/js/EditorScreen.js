import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { authFetchOk, SessionExpiredError } from "../../lib/http";
import { confirm } from "../../lib/notify";
import useScoreExport from "../../lib/useScoreExport";
import EditorScreenView from "../views/EditorScreenView";

/**
 * Editor de una partitura de la biblioteca: carga su MusicXML vigente (la última
 * versión guardada o la salida del OMR) y guarda las correcciones como versión nueva.
 *
 * Junto al editor se muestra la imagen original, con zoom al compás seleccionado
 * (las cajas de cada compás vienen en la confianza del motor).
 *
 * «Exportar» descarga la última versión guardada (la genera el servidor); si hay
 * cambios sin guardar, se avisa antes.
 *
 * Al salir con cambios sin guardar (botón, gesto o tecla atrás) pide confirmación.
 *
 * Parámetros de navegación: `sheetKey` y `name`.
 */
export default function EditorScreen({ navigation, route }) {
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
  // Cambios sin guardar en el editor (lo avisa con el evento "dirty").
  const dirtyRef = useRef(false);
  const { openExport, menuProps: exportMenu } = useScoreExport();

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
        case "dirty":
          dirtyRef.current = Boolean(event.dirty);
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

  const exportScore = useCallback(async () => {
    if (dirtyRef.current) {
      const accepted = await confirm(
        "Cambios sin guardar",
        "Se exportará la última versión guardada, sin los cambios que aún no has guardado.",
        "Exportar"
      );
      if (!accepted) return;
    }
    openExport({ sheetKey, name: score?.name || name });
  }, [name, openExport, score, sheetKey]);

  // Salir con cambios sin guardar: se pide confirmación (botón de volver, gesto o tecla atrás).
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (event) => {
        if (!dirtyRef.current) return;
        event.preventDefault();
        confirm(
          "Cambios sin guardar",
          "Si sales ahora se perderán los cambios que no has guardado.",
          "Salir sin guardar"
        ).then((accepted) => {
          if (accepted) {
            dirtyRef.current = false;
            navigation.dispatch(event.data.action);
          }
        });
      }),
    [navigation]
  );

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate("Main", { screen: "Conversions" });
  }, [navigation]);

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
      onBack={goBack}
      onSave={saveScore}
      onExport={exportScore}
      exportMenu={exportMenu}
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
