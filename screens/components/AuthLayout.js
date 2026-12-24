import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts } from "../styles/theme";
import AppText from "./ui/AppText";
import Icon from "./ui/Icon";
import Logo from "./ui/Logo";
import useLayout from "./ui/useLayout";

const FEATURES = [
  { icon: "camera-outline", text: "Escanea con el móvil o sube fotos y PDF" },
  { icon: "alert-outline", text: "Te señalamos los compases dudosos" },
  { icon: "download-outline", text: "Exporta a PDF, MIDI o MusicXML" },
];

/** Pentagramas de fondo del panel de marca (decorativos). */
function StaffLines({ style }) {
  return (
    <View style={[styles.staff, style]} pointerEvents="none">
      {[0, 1, 2, 3, 4].map((line) => (
        <View key={line} style={styles.staffLine} />
      ))}
    </View>
  );
}

/**
 * Maqueta de las pantallas de acceso: panel de marca (a la izquierda en pantalla
 * ancha, arriba en el móvil) y el formulario.
 */
export default function AuthLayout({ children }) {
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();

  const brand = (
    <View
      style={[
        styles.brand,
        wide ? styles.brandWide : [styles.brandNarrow, { paddingTop: insets.top + 40 }],
      ]}
    >
      <StaffLines style={wide ? styles.staffWideA : styles.staffNarrow} />
      {wide && <StaffLines style={styles.staffWideB} />}
      <Logo size={wide ? 44 : 48} withName={wide} />
      <View style={wide ? styles.brandTextWide : styles.brandTextNarrow}>
        <AppText style={[styles.headline, wide && styles.headlineWide]}>
          {wide ? "De papel a MusicXML, y corregido en minutos." : "De papel a MusicXML"}
        </AppText>
        {wide ? (
          <View style={styles.features}>
            {FEATURES.map((feature) => (
              <View key={feature.icon} style={styles.feature}>
                <Icon name={feature.icon} size={22} color={colors.accent} />
                <AppText color="#E3DBFA">{feature.text}</AppText>
              </View>
            ))}
          </View>
        ) : (
          <AppText color="#D9CFF7">
            Fotografía una partitura, conviértela y corrígela desde el móvil o el ordenador.
          </AppText>
        )}
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, wide && styles.scrollWide]}
        keyboardShouldPersistTaps="handled"
      >
        {brand}
        <View style={[styles.formArea, wide && styles.formAreaWide]}>
          <View style={styles.form}>{children}</View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  scrollWide: { flexDirection: "row", minHeight: "100%" },
  brand: { backgroundColor: colors.ink, overflow: "hidden" },
  brandNarrow: {
    paddingHorizontal: 28,
    paddingBottom: 32,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: 20,
  },
  brandWide: { flex: 1, padding: 56, justifyContent: "space-between" },
  brandTextNarrow: { gap: 8 },
  brandTextWide: { gap: 24, maxWidth: 520 },
  headline: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 36, color: colors.white },
  headlineWide: { fontSize: 46, lineHeight: 52, letterSpacing: -0.8 },
  features: { gap: 12 },
  feature: { flexDirection: "row", alignItems: "center", gap: 12 },
  staff: { position: "absolute", left: 0, right: 0, gap: 11, opacity: 0.25 },
  staffLine: { height: 1, backgroundColor: colors.accent },
  staffNarrow: { top: 52, left: "42%" },
  staffWideA: { top: "52%" },
  staffWideB: { top: "70%" },
  formArea: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 40 },
  formAreaWide: { flex: 1, justifyContent: "center", alignItems: "center" },
  form: { width: "100%", maxWidth: 400, gap: 16, alignSelf: "center" },
});
