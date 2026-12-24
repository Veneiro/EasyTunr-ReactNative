import React from "react";
import { StyleSheet, View } from "react-native";

import { colors } from "../../styles/theme";
import AppText from "./AppText";
import Icon from "./Icon";

/** Estado vacío: qué pasa y qué hacer ahora (los botones van en `children`). */
export default function EmptyState({ icon = "music-box-multiple-outline", title, text, children }) {
  return (
    <View style={styles.box}>
      <View style={styles.circle}>
        <Icon name={icon} size={56} color={colors.primary} />
      </View>
      <AppText variant="title" center>
        {title}
      </AppText>
      {text ? (
        <AppText muted center style={styles.text}>
          {text}
        </AppText>
      ) : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", gap: 14, paddingVertical: 32, paddingHorizontal: 12 },
  circle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  text: { maxWidth: 380 },
  actions: { alignSelf: "center", maxWidth: 380, width: "100%", gap: 10, marginTop: 6 },
});
