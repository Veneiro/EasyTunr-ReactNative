import { StyleSheet } from "react-native";

import { colors, radius } from "./theme";

export default StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { gap: 14, marginBottom: 4 },
  phoneTitle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 12,
  },
  searchWide: { width: 320 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: {
    flexGrow: 1,
    flexBasis: 150,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  spinner: { marginVertical: 40 },
  noResults: { marginVertical: 32 },
  nativeContent: { paddingHorizontal: 0, gap: 0 },
  nativeList: { paddingHorizontal: 20, paddingBottom: 40, gap: 10 },
  nativeRow: { marginBottom: 10 },
  nativeCard: { flex: 1 },
  columnRow: { gap: 18, marginBottom: 18 },
  editorPreload: { position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" },
  viewer: {
    flex: 1,
    backgroundColor: "rgba(20, 16, 34, 0.94)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  viewerImage: { width: "100%", height: "100%" },
  viewerClose: { position: "absolute", top: 40, right: 20 },
});
