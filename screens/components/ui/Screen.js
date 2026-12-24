import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../../styles/theme";
import useLayout from "./useLayout";

/**
 * Contenedor de una pantalla: fondo, cabecera opcional, contenido (con scroll o
 * fijo) y pie fijo opcional para el botón principal.
 *
 * - header: elemento de cabecera (p. ej. <ScreenHeader>).
 * - footer: contenido del pie fijo (se le añade la zona segura de abajo si `safeBottom`).
 * - scroll: si el contenido se desplaza (por defecto) o ocupa el alto disponible.
 * - maxWidth: ancho máximo del contenido en pantalla ancha (se centra).
 * - safeTop: añade la zona segura de arriba cuando no hay cabecera.
 * - safeBottom: añade la de abajo al pie (pantallas sin barra de pestañas).
 */
export default function Screen({
  children,
  header,
  footer,
  scroll = true,
  maxWidth,
  safeTop = false,
  safeBottom = false,
  contentStyle,
  style,
}) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const padding = wide ? 40 : 20;
  const inner = [
    styles.content,
    { paddingHorizontal: padding, paddingTop: (safeTop ? insets.top : 0) + (wide ? 28 : 8) },
    maxWidth && { maxWidth, width: "100%", alignSelf: "center" },
    contentStyle,
  ];

  return (
    <View style={[styles.root, style]}>
      {header}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[inner, styles.scrollContent]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, ...inner]}>{children}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingHorizontal: padding, paddingBottom: (safeBottom ? insets.bottom : 0) + 14 },
          ]}
        >
          <View style={maxWidth && { maxWidth, width: "100%", alignSelf: "center" }}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: { gap: 18 },
  scrollContent: { paddingBottom: 40, flexGrow: 1 },
  footer: {
    paddingTop: 14,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
