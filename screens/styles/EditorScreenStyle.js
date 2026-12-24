import { StyleSheet } from "react-native";

import { colors, type } from "./theme";

export default StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: 8,
    backgroundColor: colors.ink,
  },
  headerText: { flex: 1, minWidth: 0 },
  // minHeight/minWidth 0: sin ellos, en web el editor crece con la partitura y
  // empuja la imagen original fuera de la pantalla.
  bodyRow: { flex: 1, flexDirection: "row", minHeight: 0 },
  bodyColumn: { flex: 1, minHeight: 0 },
  editor: { flex: 3, minHeight: 0, minWidth: 0, overflow: "hidden" },
  // Imagen original: a la izquierda en pantallas anchas, debajo en móvil.
  imageSide: { flex: 2, maxWidth: 520, minHeight: 0 },
  imageBelow: { flex: 2, minHeight: 0 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  error: { ...type.body, color: colors.dangerText, textAlign: "center", maxWidth: 420 },
});
