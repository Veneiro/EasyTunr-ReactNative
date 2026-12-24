import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "../../lib/session";
import { colors, fonts, radius, shadow } from "../styles/theme";
import AppText from "./ui/AppText";
import Icon from "./ui/Icon";
import Logo from "./ui/Logo";
import useLayout from "./ui/useLayout";

/** Destinos de la navegación principal (rutas del navegador de pestañas de App.js). */
const DESTINATIONS = {
  Home: { label: "Inicio", icon: "home-outline", activeIcon: "home" },
  Conversions: { label: "Biblioteca", icon: "bookshelf", activeIcon: "bookshelf" },
  Audio: { label: "Audio", icon: "microphone-outline", activeIcon: "microphone" },
  Account: { label: "Cuenta", icon: "account-circle-outline", activeIcon: "account-circle" },
};

/** En el móvil, la pantalla de nueva conversión es un flujo a pantalla completa, sin barra. */
const FULL_SCREEN_ON_PHONE = ["Photo"];

/**
 * Barra de navegación de las pestañas (`tabBar` de @react-navigation/bottom-tabs):
 * barra inferior con el botón de escanear en el centro en el móvil, y menú lateral
 * en pantalla ancha (D15, docs/memoria/diseno-interfaz.md §4).
 */
export default function AppNavigation({ state, navigation }) {
  const { wide } = useLayout();
  const current = state.routes[state.index].name;
  const go = (name) => {
    if (name !== current) navigation.navigate(name);
  };

  if (wide) return <Sidebar current={current} go={go} />;
  if (FULL_SCREEN_ON_PHONE.includes(current)) return null;
  return <BottomBar current={current} go={go} />;
}

function BottomBar({ current, go }) {
  const insets = useSafeAreaInsets();
  const item = (name) => {
    const destination = DESTINATIONS[name];
    const active = current === name;
    const color = active ? colors.primaryText : colors.muted;
    return (
      <Pressable
        key={name}
        onPress={() => go(name)}
        style={styles.tab}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={destination.label}
      >
        <Icon name={active ? destination.activeIcon : destination.icon} size={24} color={color} />
        <AppText
          style={[styles.tabLabel, { color, fontFamily: active ? fonts.semibold : fonts.medium }]}
        >
          {destination.label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {item("Home")}
      {item("Conversions")}
      <View style={styles.tab}>
        <Pressable
          onPress={() => go("Photo")}
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
          accessibilityRole="button"
          accessibilityLabel="Nueva conversión: escanear o subir una partitura"
        >
          <Icon name="plus" size={28} color={colors.white} />
        </Pressable>
      </View>
      {item("Audio")}
      {item("Account")}
    </View>
  );
}

function Sidebar({ current, go }) {
  const { email } = useSession();
  const item = (name) => {
    const destination = DESTINATIONS[name];
    const active = current === name;
    return (
      <Pressable
        key={name}
        onPress={() => go(name)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={({ pressed, hovered }) => [
          styles.sideItem,
          (active || pressed) && styles.sideItemActive,
          hovered && !active && styles.sideItemHover,
        ]}
      >
        <Icon
          name={active ? destination.activeIcon : destination.icon}
          size={22}
          color={active ? colors.white : colors.inkText}
        />
        <AppText
          style={[
            styles.sideLabel,
            { color: active ? colors.white : colors.inkText },
            active && { fontFamily: fonts.semibold },
          ]}
        >
          {destination.label}
        </AppText>
      </Pressable>
    );
  };
  const accountActive = current === "Account";

  return (
    <View style={styles.sidebar} accessibilityRole="navigation">
      <View style={styles.sideLogo}>
        <Logo size={36} withName />
      </View>
      <Pressable
        onPress={() => go("Photo")}
        accessibilityRole="button"
        accessibilityLabel="Nueva conversión"
        style={({ pressed }) => [
          styles.newButton,
          (pressed || current === "Photo") && styles.newButtonActive,
        ]}
      >
        <Icon name="plus" size={20} color={colors.white} />
        <AppText style={styles.newButtonText}>Nueva conversión</AppText>
      </Pressable>
      <View style={styles.sideNav}>
        {item("Home")}
        {item("Conversions")}
        {item("Audio")}
      </View>
      <Pressable
        onPress={() => go("Account")}
        accessibilityRole="tab"
        accessibilityState={{ selected: accountActive }}
        accessibilityLabel="Cuenta y ajustes"
        style={[styles.accountCard, accountActive && styles.sideItemActive]}
      >
        <View style={styles.avatar}>
          <AppText style={styles.avatarText}>{(email || "?").charAt(0).toUpperCase()}</AppText>
        </View>
        <View style={styles.accountText}>
          <AppText variant="smallStrong" color={colors.white} numberOfLines={1}>
            {email}
          </AppText>
          <AppText variant="caption" color={colors.inkMuted}>
            Cuenta y ajustes
          </AppText>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomBar: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: "center", gap: 2, minHeight: 50, justifyContent: "flex-start" },
  tabLabel: { fontSize: 12, lineHeight: 16 },
  fab: {
    width: 56,
    height: 56,
    marginTop: -26,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.floating,
  },
  fabPressed: { backgroundColor: colors.primaryDark },
  sidebar: {
    width: 248,
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 24,
    gap: 24,
  },
  sideLogo: { paddingHorizontal: 6 },
  newButton: {
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  newButtonActive: { backgroundColor: colors.primaryDark },
  newButtonText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 15 },
  sideNav: { gap: 4, flex: 1 },
  sideItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
  },
  sideItemActive: { backgroundColor: "rgba(180, 140, 255, 0.18)" },
  sideItemHover: { backgroundColor: "rgba(255, 255, 255, 0.06)" },
  sideLabel: { fontFamily: fonts.medium, fontSize: 15 },
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: fonts.bold, color: colors.ink, fontSize: 15 },
  accountText: { flex: 1, minWidth: 0 },
});
