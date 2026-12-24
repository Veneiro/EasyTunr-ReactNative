import React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import SheetRow from "../components/SheetRow";
import AppText from "../components/ui/AppText";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Icon from "../components/ui/Icon";
import Notice from "../components/ui/Notice";
import PageTitle from "../components/ui/PageTitle";
import Screen from "../components/ui/Screen";
import useLayout from "../components/ui/useLayout";
import styles from "../styles/HomeScreenStyle";
import { colors } from "../styles/theme";

/** Acceso directo en forma de tarjeta (icono, título y descripción). */
function Shortcut({ icon, title, text, onPress, primary, style }) {
  const fg = primary ? colors.white : colors.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={text ? `${title}. ${text}` : title}
      style={({ pressed }) => [
        styles.shortcut,
        primary ? styles.shortcutPrimary : styles.shortcutPlain,
        pressed && (primary ? styles.shortcutPrimaryPressed : styles.shortcutPressed),
        style,
      ]}
    >
      <View style={[styles.shortcutIcon, primary && styles.shortcutIconPrimary]}>
        <Icon name={icon} size={24} color={primary ? colors.white : colors.primary} />
      </View>
      <View style={styles.shortcutText}>
        <AppText variant={primary ? "heading" : "bodyStrong"} color={fg}>
          {title}
        </AppText>
        {text ? (
          <AppText variant="small" color={primary ? "#E7E0FF" : colors.muted}>
            {text}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Lista de partituras; `bare` sin marco propio, para cuando ya va dentro de una tarjeta. */
function SheetList({ sheets, onOpenSheet, bare }) {
  return (
    <View style={bare ? styles.bareList : styles.list}>
      {sheets.map((sheet, index) => (
        <SheetRow
          key={sheet.sheet_key}
          sheet={sheet}
          onPress={() => onOpenSheet(sheet)}
          last={index === sheets.length - 1}
        />
      ))}
    </View>
  );
}

export default function HomeScreenView(props) {
  const { wide } = useLayout();
  return wide ? <WideHome {...props} /> : <PhoneHome {...props} />;
}

/** Móvil: la acción principal (escanear) arriba y las recientes debajo. */
function PhoneHome({
  name,
  loading,
  error,
  recent,
  canScan,
  isWeb,
  onStart,
  onOpenSheet,
  onOpenLibrary,
  onOpenAudio,
  onOpenAccount,
}) {
  return (
    <Screen safeTop>
      <View style={styles.hello}>
        <View style={styles.helloText}>
          <AppText muted>{name ? `Hola, ${name}` : "Hola"}</AppText>
          <AppText variant="display" accessibilityRole="header">
            ¿Qué convertimos hoy?
          </AppText>
        </View>
        <Pressable
          onPress={onOpenAccount}
          accessibilityRole="button"
          accessibilityLabel="Cuenta"
          style={styles.avatar}
        >
          <AppText variant="subheading" color={colors.primaryText}>
            {(name || "?").charAt(0)}
          </AppText>
        </Pressable>
      </View>

      <Shortcut
        primary
        icon={canScan ? "line-scan" : "camera-outline"}
        title={canScan ? "Escanear partitura" : "Fotografiar partitura"}
        text={
          canScan
            ? "Recorta y endereza automáticamente. Puedes añadir varias páginas."
            : "Haz una foto de frente y con buena luz. Puedes añadir varias páginas."
        }
        onPress={() => onStart(canScan ? "scan" : "camera")}
        style={styles.hero}
      />

      <View style={styles.tiles}>
        <Shortcut
          icon="image-multiple-outline"
          title={isWeb ? "Fotos o PDF" : "Fotos de la galería"}
          onPress={() => onStart("gallery")}
          style={styles.tile}
        />
        {!isWeb && (
          <Shortcut
            icon="file-pdf-box"
            title="Importar PDF"
            onPress={() => onStart("pdf")}
            style={styles.tile}
          />
        )}
        <Shortcut
          icon="microphone-outline"
          title="Grabar o subir audio"
          onPress={onOpenAudio}
          style={styles.tile}
        />
      </View>

      <View style={styles.sectionHead}>
        <AppText variant="subheading" accessibilityRole="header">
          Recientes
        </AppText>
        {recent.length > 0 && (
          <Button title="Ver todo" variant="ghost" size="sm" onPress={onOpenLibrary} />
        )}
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={styles.spinner} />
      ) : recent.length > 0 ? (
        <SheetList sheets={recent.slice(0, 3)} onOpenSheet={onOpenSheet} />
      ) : (
        !error && (
          <Card padding={16}>
            <AppText muted>
              Aún no has convertido ninguna partitura. Empieza escaneando una hoja o subiendo un
              PDF.
            </AppText>
          </Card>
        )
      )}
    </Screen>
  );
}

/** Pantalla ancha: saludo, accesos directos, partituras sin revisar y recientes. */
function WideHome({
  name,
  greeting,
  loading,
  error,
  counts,
  recent,
  pending,
  onStart,
  onOpenSheet,
  onOpenLibrary,
  onOpenAudio,
  onOpenAccount,
}) {
  const subtitle = loading
    ? " "
    : counts.pending === 1
      ? "Tienes 1 partitura sin revisar."
      : counts.pending > 1
        ? `Tienes ${counts.pending} partituras sin revisar.`
        : counts.total > 0
          ? "Todo revisado. ¿Convertimos otra?"
          : "Empieza subiendo tu primera partitura.";

  return (
    <Screen maxWidth={1180}>
      <PageTitle title={`${greeting}${name ? `, ${name}` : ""}`} subtitle={subtitle} />
      <View style={styles.wideShortcuts}>
        <Shortcut
          primary
          icon="cloud-upload-outline"
          title="Nueva conversión"
          text="Arrastra fotos o PDF; varias imágenes se unen en una sola partitura."
          onPress={() => onStart()}
          style={styles.wideShortcut}
        />
        <Shortcut
          icon="bookshelf"
          title="Biblioteca"
          text={
            counts.total === 1
              ? "1 partitura convertida."
              : `${counts.total} partituras convertidas.`
          }
          onPress={onOpenLibrary}
          style={styles.wideShortcut}
        />
        <Shortcut
          icon="microphone-outline"
          title="Audio a partitura"
          text="Graba o sube una melodía de una sola voz (beta)."
          onPress={onOpenAudio}
          style={styles.wideShortcut}
        />
      </View>

      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={styles.spinner} />
      ) : counts.total === 0 ? (
        <Card>
          <EmptyState
            title="Aún no hay partituras"
            text="Sube una foto o un PDF de una partitura. En un par de minutos podrás corregirla y exportarla."
          >
            <Button title="Nueva conversión" icon="plus" onPress={() => onStart()} />
          </EmptyState>
        </Card>
      ) : (
        <View style={styles.wideColumns}>
          <Card style={styles.wideMain}>
            <View style={styles.cardHead}>
              <AppText variant="subheading" accessibilityRole="header">
                Sin revisar
              </AppText>
              <Button title="Ver biblioteca" variant="ghost" size="sm" onPress={onOpenLibrary} />
            </View>
            {pending.length > 0 ? (
              <SheetList sheets={pending} onOpenSheet={onOpenSheet} bare />
            ) : (
              <Notice tone="success">
                No queda nada por revisar: todas tienen una versión corregida.
              </Notice>
            )}
          </Card>
          <Card style={styles.wideSide}>
            <AppText variant="subheading" accessibilityRole="header">
              Recientes
            </AppText>
            <SheetList sheets={recent} onOpenSheet={onOpenSheet} bare />
          </Card>
        </View>
      )}

      <Card padding={18}>
        <View style={styles.tip}>
          <View style={styles.shortcutIcon}>
            <Icon name="keyboard-outline" size={24} color={colors.primary} />
          </View>
          <View style={styles.tipText}>
            <AppText variant="bodyStrong">¿Vienes de MuseScore?</AppText>
            <AppText variant="small" muted>
              El editor usa los mismos atajos: N para escribir, A–G para las notas y 1–7 para la
              figura.
            </AppText>
          </View>
          <Button title="Ver los atajos" variant="ghost" size="sm" onPress={onOpenAccount} />
        </View>
      </Card>
    </Screen>
  );
}
