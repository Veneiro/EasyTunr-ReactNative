import React from "react";
import { StyleSheet, View } from "react-native";

import { thumbnailPath } from "../../lib/sheetInfo";
import { colors } from "../styles/theme";
import AuthImage from "./AuthImage";
import Icon from "./ui/Icon";

/**
 * Miniatura de una partitura: la primera página (imagen protegida con JWT) o,
 * si no hay imagen, un icono (audio o PDF antiguo).
 */
export default function SheetThumb({ sheet, width = 44, height = 56, style }) {
  const path = thumbnailPath(sheet);
  const box = [styles.box, { width, height }, style];
  if (!path) {
    return (
      <View style={box}>
        <Icon
          name={sheet.type === "audio" ? "music-note-outline" : "file-music-outline"}
          size={Math.min(width, height) * 0.5}
          color={colors.primary}
        />
      </View>
    );
  }
  return <AuthImage path={path} style={box} resizeMode="cover" spinnerColor={colors.primary} />;
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 6,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
