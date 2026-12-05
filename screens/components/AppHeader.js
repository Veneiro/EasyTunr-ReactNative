import React, { useState } from "react";
import { StyleSheet } from "react-native";
import { Appbar, Divider, Menu } from "react-native-paper";

import { theme } from "../styles/theme";

const ICON_COLOR = "#FFFFFF";

/**
 * Cabecera común: título (vuelve a Home) y, con sesión iniciada, accesos
 * directos a las pantallas y menú de usuario.
 */
export default function AppHeader({ navigation, user, onLogout }) {
  const [menuVisible, setMenuVisible] = useState(false);

  const handleLogout = () => {
    setMenuVisible(false);
    onLogout();
  };

  return (
    <Appbar.Header style={styles.header}>
      <Appbar.Content
        style={styles.title}
        title="🎵 EasyTunr"
        color={ICON_COLOR}
        onPress={user ? () => navigation.navigate("Home") : undefined}
      />
      {user && (
        <>
          <Appbar.Action
            icon="microphone"
            color={ICON_COLOR}
            onPress={() => navigation.navigate("Audio")}
          />
          <Appbar.Action
            icon="camera"
            color={ICON_COLOR}
            onPress={() => navigation.navigate("Photo")}
          />
          <Appbar.Action
            icon="folder"
            color={ICON_COLOR}
            onPress={() => navigation.navigate("Conversions")}
          />
          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            contentStyle={styles.menu}
            anchor={
              <Appbar.Action
                icon="account-circle"
                color={ICON_COLOR}
                onPress={() => setMenuVisible(true)}
              />
            }
          >
            <Menu.Item title={`Hola, ${user}`} disabled titleStyle={styles.menuTitle} />
            <Divider />
            <Menu.Item
              title="Cerrar sesión"
              onPress={handleLogout}
              leadingIcon="logout"
              titleStyle={styles.logoutTitle}
            />
          </Menu>
        </>
      )}
    </Appbar.Header>
  );
}

const styles = StyleSheet.create({
  header: {
    justifyContent: "space-between",
    paddingHorizontal: 14,
    backgroundColor: theme.colors.primaryDark,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: "#7B61DA",
  },
  title: {
    paddingHorizontal: 8,
  },
  menu: {
    marginTop: 8,
    borderRadius: theme.radius.md,
    minWidth: 220,
    paddingVertical: 6,
    backgroundColor: "#1F1538",
  },
  menuTitle: {
    color: "#F8FAFC",
    fontWeight: "700",
  },
  logoutTitle: {
    color: "#FECACA",
    fontWeight: "600",
  },
});
