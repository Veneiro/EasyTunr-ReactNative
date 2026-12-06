import React, { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import styles from "../styles/EditorLoadingOverlayStyle";
import { theme } from "../styles/theme";

/** A partir de aquí se explica por qué tarda (la primera apertura descarga el editor). */
const SLOW_AFTER_SECONDS = 5;

const PHASE_TEXT = {
  opening: "Abriendo el editor…",
  loading: "Cargando el motor de partituras…",
};

/**
 * Tapa el editor mientras carga: en nativo, el WebView del componente web está en
 * blanco hasta que descarga su código, y después hay que compilar Verovio (WASM).
 *
 * - phase: "opening" | "loading" | "error" (con "ready" no se muestra).
 * - message: texto del error.
 * - since: momento (ms) desde el que se cuenta el tiempo de espera.
 */
export default function EditorLoadingOverlay({ phase, message, since }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (phase === "ready" || phase === "error") return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  if (phase === "ready") return null;

  if (phase === "error") {
    return (
      <View style={styles.overlay}>
        <Text style={styles.error}>No se pudo abrir el editor{message ? `: ${message}` : "."}</Text>
      </View>
    );
  }

  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <View style={styles.overlay}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
      <Text style={styles.text}>{PHASE_TEXT[phase] || PHASE_TEXT.opening}</Text>
      {seconds >= SLOW_AFTER_SECONDS && (
        <Text style={styles.hint}>
          {seconds} s · La primera vez tarda más porque se descarga el editor; después abre en un
          segundo.
        </Text>
      )}
    </View>
  );
}
