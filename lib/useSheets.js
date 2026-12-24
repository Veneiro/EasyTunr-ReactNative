/**
 * Partituras de la biblioteca (`GET /sheets`), recargadas cada vez que la
 * pantalla vuelve a primer plano (p. ej. al volver del editor con una versión
 * nueva, o al terminar una conversión).
 */
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";

import { authFetchOk, SessionExpiredError } from "./http";

/** Clave estable de una partitura (la del servidor, o un respaldo para datos antiguos). */
const getSheetKey = (sheet, index) =>
  sheet.sheet_key || sheet.musicxml || sheet.filename || `sheet-${index}`;

export default function useSheets() {
  const [sheets, setSheets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      authFetchOk("/sheets", {}, "No se pudieron cargar las partituras.")
        .then((response) => response.json())
        .then((data) => {
          if (cancelled) return;
          setSheets(
            (data.sheets || []).map((sheet, index) => ({
              ...sheet,
              sheet_key: getSheetKey(sheet, index),
            }))
          );
          setError(null);
        })
        .catch((loadError) => {
          // Con la sesión caducada App.js ya vuelve al login.
          if (!cancelled && !(loadError instanceof SessionExpiredError)) {
            setError(loadError.message);
          }
        })
        .finally(() => !cancelled && setLoading(false));
      return () => {
        cancelled = true;
      };
    }, [])
  );

  return { sheets, setSheets, loading, error };
}
