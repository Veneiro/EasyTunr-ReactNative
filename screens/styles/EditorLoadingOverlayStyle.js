import { StyleSheet } from "react-native";
import { theme } from "./theme";

export default StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
    backgroundColor: theme.colors.surface,
  },
  text: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.colors.text,
    textAlign: "center",
  },
  hint: {
    fontSize: 13,
    color: theme.colors.muted,
    textAlign: "center",
    maxWidth: 360,
  },
  error: {
    fontSize: 16,
    color: theme.colors.danger,
    textAlign: "center",
  },
});
