import React from "react";
import { StyleSheet, View } from "react-native";

import { colors, radius } from "../../styles/theme";

/** Superficie blanca con borde suave: agrupa contenido relacionado. */
export default function Card({ children, padding = 20, style, ...props }) {
  return (
    <View {...props} style={[styles.card, { padding }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    gap: 14,
  },
});
