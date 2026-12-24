import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "../../styles/theme";

/** Colores de cada estado: texto oscuro sobre fondo claro (contraste ≥ 5,2:1). */
const TONES = {
  ok: { bg: colors.successSoft, fg: colors.successText },
  warn: { bg: colors.warningSoft, fg: colors.warningText },
  progress: { bg: colors.primarySoft, fg: colors.primaryText },
  error: { bg: colors.dangerSoft, fg: colors.dangerText },
  neutral: { bg: colors.surfaceAlt, fg: colors.muted },
};

/** Etiqueta de estado («Corregida», «Sin revisar», «Procesando»…). Nunca solo color. */
export default function StatusChip({ label, tone = "neutral", style }) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }, style]}>
      <Text style={[styles.text, { color: t.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  text: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
});
