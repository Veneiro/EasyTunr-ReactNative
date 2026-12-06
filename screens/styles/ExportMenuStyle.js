import { StyleSheet } from "react-native";
import { theme } from "./theme";

export default StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(38, 26, 69, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: 18,
    gap: 10,
    ...theme.shadow,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.colors.primaryDark,
  },
  subtitle: {
    fontSize: 13,
    color: theme.colors.muted,
    marginTop: -6,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bg,
  },
  optionDisabled: {
    opacity: 0.5,
  },
  optionText: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.text,
  },
  optionDescription: {
    fontSize: 13,
    color: theme.colors.muted,
    marginTop: 2,
  },
  note: {
    fontSize: 12,
    color: theme.colors.muted,
    textAlign: "center",
  },
  cancel: {
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
});
