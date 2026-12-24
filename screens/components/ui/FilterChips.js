import React from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";

import { colors, fonts, radius } from "../../styles/theme";

/**
 * Fila de filtros excluyentes («Todas · 14», «Sin revisar · 2»…).
 * `options`: [{ value, label }]; `value`: el elegido.
 */
export default function FilterChips({ options, value, onChange, style }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={style}
      contentContainerStyle={styles.row}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.chip, active ? styles.chipActive : styles.chipIdle]}
          >
            <Text style={[styles.text, { color: active ? colors.white : colors.text }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  chipActive: { backgroundColor: colors.ink },
  chipIdle: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  text: { fontFamily: fonts.semibold, fontSize: 13 },
});
