import { StyleSheet } from "react-native";

/** Estilos de las pantallas de acceso (la maqueta común está en components/AuthLayout.js). */
export default StyleSheet.create({
  switch: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  group: { gap: 8 },
  meter: { gap: 6 },
  bars: { flexDirection: "row", gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
});
