import React from "react";
import { StyleSheet, View } from "react-native";

import AppText from "./AppText";

/** Título de página (sobre todo en pantalla ancha): título, subtítulo y acciones a la derecha. */
export default function PageTitle({ title, subtitle, children, style }) {
  return (
    <View style={[styles.row, style]}>
      <View style={styles.titles}>
        <AppText variant="display" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? <AppText muted>{subtitle}</AppText> : null}
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 16 },
  titles: { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
});
