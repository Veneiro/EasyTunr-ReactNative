import React, { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { colors, fonts, radius } from "../../styles/theme";
import AppText from "./AppText";
import IconButton from "./IconButton";

/**
 * Campo de texto con su etiqueta visible (no solo un placeholder) y un texto de
 * ayuda o de error debajo. Con `secure`, añade el botón de mostrar la contraseña.
 */
export default function TextField({
  label,
  hint,
  error,
  secure = false,
  style,
  inputStyle,
  leftIcon,
  ...inputProps
}) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  return (
    <View style={[styles.wrapper, style]}>
      {label ? <AppText variant="label">{label}</AppText> : null}
      <View
        style={[
          styles.box,
          focused && styles.boxFocused,
          error && styles.boxError,
          leftIcon && styles.boxWithIcon,
        ]}
      >
        {leftIcon}
        <TextInput
          placeholderTextColor={colors.subtle}
          accessibilityLabel={label || inputProps.placeholder}
          {...inputProps}
          secureTextEntry={secure && !revealed}
          onFocus={(event) => {
            setFocused(true);
            inputProps.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            inputProps.onBlur?.(event);
          }}
          style={[styles.input, inputStyle]}
        />
        {secure && (
          <IconButton
            icon={revealed ? "eye-off-outline" : "eye-outline"}
            label={revealed ? "Ocultar contraseña" : "Mostrar contraseña"}
            onPress={() => setRevealed((value) => !value)}
            color={colors.muted}
          />
        )}
      </View>
      {error ? (
        <AppText variant="small" color={colors.dangerText}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="small" muted>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  box: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingRight: 3,
  },
  boxWithIcon: { paddingLeft: 14, gap: 4 },
  boxFocused: { borderColor: colors.primary, borderWidth: 2 },
  boxError: { borderColor: colors.danger },
  input: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
    // En web, el contorno propio del navegador duplicaría el del recuadro.
    outlineStyle: "none",
  },
});
