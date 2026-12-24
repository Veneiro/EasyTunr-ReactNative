import React from "react";
import { Pressable, StyleSheet } from "react-native";

import { colors, radius, TOUCH_TARGET } from "../../styles/theme";
import Icon from "./Icon";

const VARIANTS = {
  plain: { bg: "transparent", pressed: colors.primarySoft, fg: colors.text, border: null },
  soft: {
    bg: colors.surfaceAlt,
    pressed: colors.primarySoft,
    fg: colors.primaryText,
    border: null,
  },
  outline: {
    bg: colors.surface,
    pressed: colors.primarySoft,
    fg: colors.primaryText,
    border: colors.border,
  },
  danger: { bg: "transparent", pressed: colors.dangerSoft, fg: colors.dangerText, border: null },
  onDark: {
    bg: "rgba(255, 255, 255, 0.10)",
    pressed: "rgba(255, 255, 255, 0.22)",
    fg: colors.white,
    border: null,
  },
};

/**
 * Botón de solo icono, de al menos 44 × 44 px. `label` es obligatoria: es lo que
 * leen los lectores de pantalla.
 */
export default function IconButton({
  icon,
  label,
  onPress,
  variant = "plain",
  size = TOUCH_TARGET,
  iconSize = 22,
  color,
  disabled = false,
  style,
}) {
  const v = VARIANTS[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        {
          width: size,
          height: size,
          backgroundColor: pressed && !disabled ? v.pressed : v.bg,
          borderWidth: v.border ? 1 : 0,
          borderColor: v.border || "transparent",
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      <Icon name={icon} size={iconSize} color={color || v.fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
