import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "../../styles/theme";
import Icon from "./Icon";

const VARIANTS = {
  primary: { bg: colors.primary, pressed: colors.primaryDark, fg: colors.white, border: null },
  secondary: {
    bg: colors.surface,
    pressed: colors.primarySoft,
    fg: colors.primaryText,
    border: colors.borderStrong,
  },
  ghost: { bg: "transparent", pressed: colors.primarySoft, fg: colors.primaryText, border: null },
  danger: {
    bg: colors.surface,
    pressed: colors.dangerSoft,
    fg: colors.dangerText,
    border: colors.dangerBorder,
  },
  onDark: {
    bg: "rgba(255, 255, 255, 0.10)",
    pressed: "rgba(255, 255, 255, 0.20)",
    fg: colors.white,
    border: "rgba(255, 255, 255, 0.22)",
  },
};

const SIZES = {
  sm: { height: 40, paddingHorizontal: 14, fontSize: 14, icon: 18 },
  md: { height: 48, paddingHorizontal: 20, fontSize: 15, icon: 20 },
  lg: { height: 52, paddingHorizontal: 22, fontSize: 16, icon: 20 },
};

/**
 * Botón de texto (con icono opcional).
 *
 * - variant: primary | secondary | ghost | danger | onDark.
 * - size: sm (40) | md (48) | lg (52).
 * - icon / iconRight: nombre del icono a la izquierda / derecha.
 * - loading: muestra un indicador y desactiva el botón.
 * - fullWidth: ocupa todo el ancho disponible.
 */
export default function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  accessibilityLabel,
}) {
  const v = VARIANTS[variant];
  const s = SIZES[size];
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          height: s.height,
          paddingHorizontal: s.paddingHorizontal,
          backgroundColor: pressed && !inactive ? v.pressed : v.bg,
          borderColor: v.border || "transparent",
          borderWidth: v.border ? 1 : 0,
          opacity: disabled && !loading ? 0.45 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={v.fg} size="small" />
        ) : (
          icon && <Icon name={icon} size={s.icon} color={v.fg} />
        )}
        <Text style={[styles.text, { color: v.fg, fontSize: s.fontSize }]} numberOfLines={1}>
          {title}
        </Text>
        {iconRight && !loading && <Icon name={iconRight} size={s.icon} color={v.fg} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  fullWidth: { alignSelf: "stretch" },
  content: { flexDirection: "row", alignItems: "center", gap: 8 },
  text: { fontFamily: fonts.semibold },
});
