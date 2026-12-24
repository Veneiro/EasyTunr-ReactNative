import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { sheetMeta, sheetName, sheetStatus } from "../../lib/sheetInfo";
import { colors, radius } from "../styles/theme";
import SheetThumb from "./SheetThumb";
import AppText from "./ui/AppText";
import IconButton from "./ui/IconButton";
import StatusChip from "./ui/StatusChip";

/**
 * Fila de una partitura: miniatura, nombre, detalles y estado. Tocarla llama a
 * `onPress`; el botón «más» (si se pasa `onMore`) abre sus acciones.
 * Con `framed`, va en su propia tarjeta; sin él, dentro de una lista con divisores.
 */
export default function SheetRow({ sheet, onPress, onLongPress, onMore, framed, last, active }) {
  const status = sheetStatus(sheet);
  const name = sheetName(sheet);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={200}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${status.label}`}
      accessibilityHint={onPress ? "Abre la partitura en el editor" : undefined}
      style={({ pressed }) => [
        styles.row,
        framed ? styles.framed : !last && styles.divider,
        (pressed || active) && styles.pressed,
        active && styles.active,
      ]}
    >
      <SheetThumb sheet={sheet} />
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {name}
        </AppText>
        <AppText variant="small" muted numberOfLines={1}>
          {sheetMeta(sheet)}
        </AppText>
      </View>
      <StatusChip label={status.label} tone={status.tone} style={styles.chip} />
      {onMore ? (
        <IconButton
          icon="dots-vertical"
          label={`Más opciones de ${name}`}
          onPress={onMore}
          color={colors.muted}
          style={styles.more}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 8,
    minHeight: 76,
    backgroundColor: colors.surface,
  },
  framed: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.surfaceAlt },
  active: { borderColor: colors.primary, transform: [{ scale: 1.02 }] },
  text: { flex: 1, minWidth: 0, gap: 2 },
  chip: { alignSelf: "center" },
  more: { marginLeft: -4 },
});
