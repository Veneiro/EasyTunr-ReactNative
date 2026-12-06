import { StyleSheet } from "react-native";
import { theme } from "./theme";

export default StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bg,
  },
  headerText: {
    flex: 1,
  },
  headerButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  headerButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.colors.primaryDark,
  },
  subtitle: {
    fontSize: 13,
    color: theme.colors.muted,
    marginTop: 2,
  },
  bodyRow: {
    flex: 1,
    flexDirection: "row",
  },
  bodyColumn: {
    flex: 1,
  },
  editor: {
    flex: 3,
  },
  // Imagen original: a la izquierda en pantallas anchas, debajo en móvil.
  imageSide: {
    flex: 2,
    borderRightWidth: 1,
    borderColor: theme.colors.border,
  },
  imageBelow: {
    flex: 2,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  error: {
    fontSize: 16,
    color: theme.colors.danger,
    textAlign: "center",
  },
});
