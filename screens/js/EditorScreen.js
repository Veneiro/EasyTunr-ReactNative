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
 * Revisión: al abrirla se apunta en el servidor que ya se ha abierto y cuántos
 * avisos tiene (pasa de «Sin revisar» a «En corrección», o a «Corregida» si no
 * tiene ninguno), y al guardar se manda cuántos quedan y cuáles se han ignorado.
 *
 * «Exportar» pide al editor que guarde los cambios pendientes (así se exporta lo
 * que se ve) y, si quedan avisos sin resolver, lo dice antes de abrir el menú.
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
  // Cada vez que cambia, el editor guarda lo pendiente y responde con el evento "export".
  const [exportRequest, setExportRequest] = useState(0);
  const reviewSentRef = useRef(false);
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

  // Acción nativa que llama el editor (componente web) con `{ musicxml, review }`:
  // devuelve el resultado en lugar de lanzar.
  const saveScore = useCallback(
    async ({ musicxml, review }) => {
      try {
        const response = await authFetchOk(
          `/sheets/${encodeURIComponent(sheetKey)}/musicxml`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ musicxml, review }),
          },
          "No se pudo guardar la partitura."
        );
        const { version, created } = await response.json();
        // Solo cambia la versión: `score` no se sustituye para no recargar el editor.
        setScore((previous) => previous && { ...previous, version });
        const left = review?.warnings
          ? ` · quedan ${review.warnings} ${review.warnings === 1 ? "aviso" : "avisos"}`
          : " · sin avisos: corregida";
        return {
          ok: true,
          message: `${created ? `Guardada (versión ${version})` : "Revisión guardada"}${left}`,
        };
      } catch (saveError) {
        return { ok: false, message: saveError.message };
      }
    },
    [sheetKey]
  );

  // La primera vez que se dibuja, se apunta que se ha abierto y cuántos avisos tiene.
  const sendReview = useCallback(
    (review) => {
      if (reviewSentRef.current || !review) return;
      reviewSentRef.current = true;
      authFetchOk(
        `/sheets/${encodeURIComponent(sheetKey)}/review`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(review),
        },
        "No se pudo guardar el estado de la revisión."
      ).catch((reviewError) => {
        // No impide corregir: se vuelve a intentar al guardar.
        console.warn(`[editor] ${reviewError.message}`);
      });
    },
    [sheetKey]
  );

  const openExportMenu = useCallback(
    () => openExport({ sheetKey, name: score?.name || name }),
    [name, openExport, score, sheetKey]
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
          sendReview(event.review);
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
        case "export": {
          if (!event.saved) {
            const accepted = await confirm(
              "No se han podido guardar los cambios",
              "Se exportará la última versión guardada, sin los cambios que aún no has guardado.",
              "Exportar"
            );
            if (!accepted) return;
          } else if (event.warnings > 0) {
            const accepted = await confirm(
              "Quedan avisos sin resolver",
              `La partitura tiene ${event.warnings} ${event.warnings === 1 ? "aviso" : "avisos"} ` +
                "sin revisar. Puedes exportarla igualmente o volver y corregirlos (F8 o ◀ ▶ para recorrerlos).",
              "Exportar igualmente"
            );
            if (!accepted) return;
          }
          openExportMenu();
          break;
        }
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
    [openExportMenu, openedAt, score, sendReview]
  );

  // Con el editor listo, él guarda lo pendiente y responde; si no, se exporta lo guardado.
  const exportScore = useCallback(() => {
    if (editorStatus.phase === "ready") setExportRequest((count) => count + 1);
    else openExportMenu();
  }, [editorStatus.phase, openExportMenu]);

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
      exportRequest={exportRequest}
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
