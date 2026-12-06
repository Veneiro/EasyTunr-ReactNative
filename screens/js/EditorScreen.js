import React, { useCallback, useEffect, useState } from "react";

import { authFetchOk, SessionExpiredError } from "../../lib/http";
import EditorScreenView from "../views/EditorScreenView";

/**
 * Editor de una partitura de la biblioteca: carga su MusicXML vigente (la última
 * versión guardada o la salida del OMR) y guarda las correcciones como versión nueva.
 *
 * Parámetros de navegación: `sheetKey` y `name`.
 */
export default function EditorScreen({ route }) {
  const { sheetKey, name } = route.params;
  const [score, setScore] = useState(null);
  const [error, setError] = useState(null);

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

  return (
    <EditorScreenView name={score?.name || name} score={score} error={error} onSave={saveScore} />
  );
}
