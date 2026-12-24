import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../../styles/theme";
import AppText from "./AppText";
import IconButton from "./IconButton";

/**
 * Cabecera de una pantalla en el móvil: volver (o cerrar), título y acciones a la
 * derecha. Respeta la zona segura de arriba (muesca, barra de estado).
 */
export default function ScreenHeader({
  title,
  subtitle,
  onBack,
  backIcon = "chevron-left",
  right,
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      {onBack ? (
        <IconButton
          icon={backIcon}
          label={backIcon === "close" ? "Cerrar" : "Volver"}
          onPress={onBack}
          iconSize={26}
        />
      ) : (
        <View style={styles.spacer} />
      )}
      <View style={styles.titles}>
        {title ? (
          <AppText variant="heading" numberOfLines={1} accessibilityRole="header">
            {title}
          </AppText>
        ) : null}
        {subtitle ? (
          <AppText variant="caption" muted numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingBottom: 8,
    backgroundColor: colors.bg,
  },
  spacer: { width: 12 },
  titles: { flex: 1, minWidth: 0 },
});
