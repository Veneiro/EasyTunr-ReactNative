import React from "react";
import { View } from "react-native";

import AppText from "../components/ui/AppText";
import Card from "../components/ui/Card";
import Icon from "../components/ui/Icon";
import ListRow from "../components/ui/ListRow";
import PageTitle from "../components/ui/PageTitle";
import Screen from "../components/ui/Screen";
import Sheet from "../components/ui/Sheet";
import useLayout from "../components/ui/useLayout";
import styles from "../styles/AccountScreenStyle";
import { colors } from "../styles/theme";

function Shortcuts({ shortcuts }) {
  return (
    <View>
      {shortcuts.map((shortcut, index) => (
        <View
          key={shortcut.label}
          style={[styles.shortcut, index > 0 && styles.shortcutDivider]}
          accessible
          accessibilityLabel={`${shortcut.label}: ${shortcut.keys.join(" ")}`}
        >
          <AppText variant="small" style={styles.shortcutLabel}>
            {shortcut.label}
          </AppText>
          <View style={styles.keys}>
            {shortcut.keys.map((key, keyIndex) => (
              <View key={`${key}-${keyIndex}`} style={styles.key}>
                <AppText variant="smallStrong">{key}</AppText>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function Group({ title, children }) {
  return (
    <View style={styles.group}>
      <AppText variant="overline" muted style={styles.groupTitle}>
        {title}
      </AppText>
      <View style={styles.groupBox}>{children}</View>
    </View>
  );
}

export default function AccountScreenView({
  email,
  counts,
  shortcuts,
  shortcutsOpen,
  onOpenShortcuts,
  onCloseShortcuts,
  onSignOut,
  version,
}) {
  const { wide } = useLayout();
  const initial = (email || "?").charAt(0).toUpperCase();
  const summary = `${counts.total} ${counts.total === 1 ? "partitura" : "partituras"}${
    counts.pending + counts.reviewing ? ` · ${counts.pending + counts.reviewing} por revisar` : ""
  }`;

  const profile = (
    <View style={styles.profile}>
      <View style={styles.avatar}>
        <AppText style={styles.avatarText}>{initial}</AppText>
      </View>
      <View style={styles.profileText}>
        <AppText variant={wide ? "subheading" : "heading"} numberOfLines={1}>
          {email}
        </AppText>
        <AppText variant="small" muted>
          {summary}
        </AppText>
      </View>
    </View>
  );

  const session = <ListRow icon="logout" title="Cerrar sesión" onPress={onSignOut} danger last />;

  if (wide) {
    return (
      <Screen maxWidth={1100}>
        <PageTitle title="Cuenta y ajustes" />
        <View style={styles.columns}>
          <View style={styles.mainColumn}>
            <Card>{profile}</Card>
            <Card padding={0} style={styles.listCard}>
              {session}
            </Card>
            {version ? (
              <AppText variant="caption" muted>
                EasyTunr {version}
              </AppText>
            ) : null}
          </View>
          <Card style={styles.sideColumn}>
            <View style={styles.cardHead}>
              <Icon name="keyboard-outline" size={22} color={colors.primary} />
              <AppText variant="subheading" accessibilityRole="header">
                Atajos del editor
              </AppText>
            </View>
            <AppText variant="small" muted>
              Los mismos que MuseScore 4.
            </AppText>
            <Shortcuts shortcuts={shortcuts} />
          </Card>
        </View>
      </Screen>
    );
  }

  return (
    <Screen safeTop>
      <View style={styles.phoneProfile}>{profile}</View>
      <Group title="Editor">
        <ListRow
          icon="keyboard-outline"
          title="Atajos de teclado"
          subtitle="Para tablet u ordenador con teclado"
          onPress={onOpenShortcuts}
          last
        />
      </Group>
      <Group title="Sesión">{session}</Group>
      {version ? (
        <AppText variant="caption" muted center>
          EasyTunr {version}
        </AppText>
      ) : null}
      <Sheet
        visible={shortcutsOpen}
        onClose={onCloseShortcuts}
        title="Atajos del editor"
        subtitle="Los mismos que MuseScore 4"
      >
        <Shortcuts shortcuts={shortcuts} />
      </Sheet>
    </Screen>
  );
}
