import { StyleSheet } from "react-native";
import { theme } from "./theme";

export default StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#2b2b2b",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: theme.colors.bg,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
  },
  headerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.muted,
  },
  toggle: {
    marginLeft: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  toggleText: {
    fontSize: 12,
    color: theme.colors.primaryDark,
  },
  toggleDisabled: {
    opacity: 0.35,
  },
  panel: {
    flex: 1,
    overflow: "hidden",
  },
  spinner: {
    flex: 1,
  },
  message: {
    color: "#ccc",
    textAlign: "center",
    marginTop: 24,
  },
  highlight: {
    position: "absolute",
    borderWidth: 3,
    borderColor: "#ff3b30",
    backgroundColor: "rgba(255, 59, 48, 0.12)",
    borderRadius: 4,
  },
});
