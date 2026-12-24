import { StyleSheet } from "react-native";

import { colors, fonts, radius } from "./theme";

export default StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: 14 },
  phoneProfile: { paddingTop: 16, paddingBottom: 4 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink },
  profileText: { flex: 1, minWidth: 0, gap: 2 },
  group: { gap: 8 },
  groupTitle: { marginLeft: 4 },
  groupBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  columns: { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "flex-start" },
  mainColumn: { flexGrow: 1, flexBasis: 420, gap: 16 },
  sideColumn: { flexGrow: 1, flexBasis: 300, maxWidth: 440 },
  listCard: { overflow: "hidden", gap: 0 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  shortcut: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9 },
  shortcutDivider: { borderTopWidth: 1, borderTopColor: colors.divider },
  shortcutLabel: { flex: 1 },
  keys: { flexDirection: "row", gap: 4 },
  key: {
    minWidth: 26,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderBottomWidth: 2,
    borderColor: colors.borderStrong,
    borderRadius: 6,
    backgroundColor: colors.surface,
    alignItems: "center",
  },
});
