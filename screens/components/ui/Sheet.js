import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, radius, shadow } from "../../styles/theme";
import AppText from "./AppText";
import IconButton from "./IconButton";
import useLayout from "./useLayout";

/**
 * Panel modal que se adapta a la pantalla: hoja que sube desde abajo en el móvil
 * y diálogo centrado en pantalla ancha. Tocar fuera lo cierra (salvo `locked`).
 */
export default function Sheet({ visible, onClose, title, subtitle, children, locked = false }) {
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const close = locked ? undefined : onClose;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={wide ? "fade" : "slide"}
      onRequestClose={close}
    >
      <View style={[styles.backdrop, wide ? styles.backdropWide : styles.backdropNarrow]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
        />
        <View
          style={[
            styles.panel,
            wide ? styles.panelWide : [styles.panelNarrow, { paddingBottom: insets.bottom + 20 }],
          ]}
          accessibilityViewIsModal
        >
          {!wide && <View style={styles.handle} />}
          {wide && !title && !locked ? (
            <IconButton
              icon="close"
              label="Cerrar"
              onPress={onClose}
              style={styles.floatingClose}
            />
          ) : null}
          {title ? (
            <View style={styles.head}>
              <View style={styles.titles}>
                <AppText variant="heading" accessibilityRole="header">
                  {title}
                </AppText>
                {subtitle ? (
                  <AppText variant="small" muted numberOfLines={1}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
              {!locked && <IconButton icon="close" label="Cerrar" onPress={onClose} />}
            </View>
          ) : null}
          <ScrollView bounces={false} contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  backdropNarrow: { justifyContent: "flex-end" },
  backdropWide: { justifyContent: "center", alignItems: "center", padding: 24 },
  panel: { backgroundColor: colors.surface, ...shadow.floating },
  panelNarrow: {
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingTop: 10,
    paddingHorizontal: 16,
    maxHeight: "90%",
  },
  panelWide: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "90%",
    borderRadius: radius.xxl,
    padding: 24,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
    alignSelf: "center",
    marginBottom: 8,
  },
  floatingClose: { position: "absolute", top: 12, right: 12, zIndex: 1 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 },
  titles: { flex: 1, minWidth: 0 },
  body: { gap: 12, paddingTop: 12, paddingHorizontal: 4 },
});
