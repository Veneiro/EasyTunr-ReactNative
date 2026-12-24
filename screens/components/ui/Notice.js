import React from "react";
import { StyleSheet, View } from "react-native";

import { colors, radius } from "../../styles/theme";
import AppText from "./AppText";
import Icon from "./Icon";

const TONES = {
  info: { bg: colors.primarySoft, fg: "#3A2A80", icon: "information-outline" },
  warn: { bg: colors.warningSoft, fg: "#6B4000", icon: "alert-outline" },
  error: { bg: colors.dangerSoft, fg: colors.dangerText, icon: "alert-circle-outline" },
  success: { bg: colors.successSoft, fg: colors.successText, icon: "check-circle-outline" },
};

/** Aviso dentro de la pantalla (información, advertencia, error o éxito), con acción opcional. */
export default function Notice({ tone = "info", icon, children, action, style }) {
  const t = TONES[tone];
  return (
    <View
      style={[styles.box, { backgroundColor: t.bg }, style]}
      accessibilityRole={tone === "error" ? "alert" : undefined}
    >
      <Icon name={icon || t.icon} size={20} color={t.fg} style={styles.icon} />
      <AppText variant="small" color={t.fg} style={styles.text}>
        {children}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.lg,
  },
  icon: { alignSelf: "flex-start", marginTop: 0 },
  text: { flex: 1 },
});
