import { StyleSheet } from "react-native";

import { colors, type } from "./theme";

export default StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
    backgroundColor: colors.surface,
  },
  text: { ...type.bodyStrong, color: colors.text, textAlign: "center" },
  hint: { ...type.small, color: colors.muted, textAlign: "center", maxWidth: 360 },
  error: { ...type.body, color: colors.dangerText, textAlign: "center", maxWidth: 420 },
});
