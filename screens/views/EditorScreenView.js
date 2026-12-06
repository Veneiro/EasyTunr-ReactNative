import React from "react";
import { ActivityIndicator, Text, View } from "react-native";

import ScoreView from "../components/ScoreView.dom";
import styles from "../styles/EditorScreenStyle";
import { theme } from "../styles/theme";

/** "Salida del OMR (copisteria)" o "Versión 2", según la versión abierta. */
const versionLabel = (score) =>
  score.version > 0
    ? `Versión ${score.version}`
    : `Salida del OMR${score.engine ? ` (${score.engine})` : ""}`;

export default function EditorScreenView({ name, score, error, onSave }) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>
          {name || "Partitura"}
        </Text>
        {score && <Text style={styles.subtitle}>{versionLabel(score)}</Text>}
      </View>

      {error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : !score ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      ) : (
        <View style={styles.editor}>
          <ScoreView
            musicxml={score.musicxml}
            confidence={score.confidence}
            onSave={onSave}
            dom={{ style: { flex: 1 } }}
          />
        </View>
      )}
    </View>
  );
}
