import React from "react";
import { StyleSheet, View } from "react-native";

import { colors, fonts } from "../../styles/theme";
import AppText from "./AppText";
import Icon from "./Icon";

/** Marca de EasyTunr: nota sobre un cuadrado violeta y, opcionalmente, el nombre. */
export default function Logo({ size = 40, withName = false, nameColor = colors.white }) {
  return (
    <View style={styles.row} accessibilityRole="image" accessibilityLabel="EasyTunr">
      <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.28 }]}>
        <Icon name="music-note" size={size * 0.6} color={colors.white} />
      </View>
      {withName && (
        <AppText style={[styles.name, { fontSize: size * 0.52, color: nameColor }]}>
          EasyTunr
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  mark: { backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fonts.heading },
});
