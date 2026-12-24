import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { colors } from "../../styles/theme";
import AppText from "./AppText";
import Icon from "./Icon";

/**
 * Fila de una lista de opciones (ajustes, acciones): icono, título, subtítulo y,
 * a la derecha, una flecha o lo que se pase en `right`.
 */
export default function ListRow({
  icon,
  title,
  subtitle,
  onPress,
  right,
  danger = false,
  last = false,
  accessibilityLabel,
}) {
  const tint = danger ? colors.dangerText : colors.primaryText;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={accessibilityLabel || title}
      style={({ pressed }) => [
        styles.row,
        !last && styles.divider,
        pressed && onPress && styles.pressed,
      ]}
    >
      {icon ? (
        <View style={[styles.iconTile, danger && styles.iconTileDanger]}>
          <Icon name={icon} size={20} color={tint} />
        </View>
      ) : null}
      <View style={styles.text}>
        <AppText variant="bodyStrong" color={danger ? colors.dangerText : colors.text}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" muted>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right !== undefined
        ? right
        : onPress && !danger && <Icon name="chevron-right" size={20} color={colors.subtle} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.surfaceAlt },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  iconTileDanger: { backgroundColor: colors.dangerSoft },
  text: { flex: 1, gap: 1 },
});
