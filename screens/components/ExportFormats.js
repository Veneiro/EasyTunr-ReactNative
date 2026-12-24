import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { EXPORT_FORMATS } from "../../lib/exportFormats";
import { colors, fonts, radius } from "../styles/theme";
import AppText from "./ui/AppText";

const BADGES = { pdf: "PDF", midi: "MID", musicxml: "XML" };

/**
 * Los formatos de exportación como botones (PDF, MIDI, MusicXML).
 * - layout: "tiles" (tres en fila, para el móvil) o "list" (uno por fila, con su descripción).
 * - busyFormat: el que se está exportando (indicador); los demás quedan desactivados.
 */
export default function ExportFormats({ onSelect, busyFormat, layout = "list" }) {
  const tiles = layout === "tiles";
  return (
    <View style={tiles ? styles.tiles : styles.list}>
      {EXPORT_FORMATS.map((item) => {
        const busy = busyFormat === item.format;
        const disabled = Boolean(busyFormat) && !busy;
        return (
          <Pressable
            key={item.format}
            onPress={() => onSelect(item.format)}
            disabled={Boolean(busyFormat)}
            accessibilityRole="button"
            accessibilityLabel={`Exportar en ${item.label}. ${item.description}`}
            accessibilityState={{ disabled, busy }}
            style={({ pressed }) => [
              tiles ? styles.tile : styles.row,
              (pressed || busy) && styles.pressed,
              disabled && styles.disabled,
            ]}
          >
            <View style={styles.badge}>
              {busy ? (
                <ActivityIndicator color={colors.primaryText} size="small" />
              ) : (
                <AppText variant="caption" color={colors.primaryText} style={styles.badgeText}>
                  {BADGES[item.format] || item.label}
                </AppText>
              )}
            </View>
            <View style={tiles ? styles.tileText : styles.rowText}>
              <AppText variant="bodyStrong" center={tiles}>
                {item.label}
              </AppText>
              <AppText variant="caption" muted center={tiles} numberOfLines={tiles ? 2 : 3}>
                {item.description}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", gap: 8 },
  list: { gap: 4 },
  tile: {
    flex: 1,
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
  disabled: { opacity: 0.45 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: fonts.bold },
  tileText: { alignItems: "center", gap: 2 },
  rowText: { flex: 1, gap: 1 },
});
