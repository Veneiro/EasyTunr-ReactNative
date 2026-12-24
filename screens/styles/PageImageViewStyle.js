import { StyleSheet } from "react-native";

import { colors, fonts, radius } from "./theme";

/** Panel oscuro de la imagen original: el papel destaca y el compás se recuadra en ámbar. */
export default StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.inkSoft },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 48,
  },
  headerText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, color: "#D9CFF7" },
  toggle: {
    minHeight: 36,
    minWidth: 36,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    backgroundColor: "rgba(255, 255, 255, 0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  toggleText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.white },
  toggleDisabled: { opacity: 0.35 },
  panel: {
    flex: 1,
    overflow: "hidden",
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: radius.sm,
    backgroundColor: "#3A3160",
  },
  spinner: { flex: 1 },
  message: { color: colors.inkText, textAlign: "center", marginTop: 24, fontFamily: fonts.regular },
  highlight: {
    position: "absolute",
    borderWidth: 3,
    borderColor: colors.warning,
    backgroundColor: "rgba(232, 162, 58, 0.14)",
    borderRadius: 4,
  },
});
