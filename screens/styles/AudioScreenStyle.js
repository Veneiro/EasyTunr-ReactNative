import { StyleSheet } from "react-native";

import { colors, fonts, radius } from "./theme";

export default StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12 },
  beta: { alignSelf: "center" },
  phoneHead: { gap: 8, paddingTop: 12 },
  wideHead: { gap: 6 },
  recorder: {
    alignItems: "center",
    gap: 16,
    paddingVertical: 20,
    borderRadius: radius.lg,
    backgroundColor: colors.bg,
  },
  timer: {
    fontFamily: fonts.heading,
    fontSize: 36,
    lineHeight: 42,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  recordButton: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 6,
  },
  recordButtonOff: { backgroundColor: colors.primary, borderColor: colors.primarySoft },
  recordButtonOn: { backgroundColor: colors.danger, borderColor: colors.dangerSoft },
  recordButtonPressed: { opacity: 0.85 },
  stopSquare: { width: 26, height: 26, borderRadius: 6, backgroundColor: colors.white },
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  fileText: { flex: 1, minWidth: 0 },
  columns: { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "flex-start" },
  mainColumn: { flexGrow: 2, flexBasis: 480 },
  sideColumn: { flexGrow: 1, flexBasis: 300 },
  list: { marginHorizontal: -20, borderTopWidth: 1, borderTopColor: colors.divider },
});
