import React from "react";
import { Pressable, View } from "react-native";

import SheetRow from "../components/SheetRow";
import AppText from "../components/ui/AppText";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Icon from "../components/ui/Icon";
import IconButton from "../components/ui/IconButton";
import Notice from "../components/ui/Notice";
import Screen from "../components/ui/Screen";
import StatusChip from "../components/ui/StatusChip";
import useLayout from "../components/ui/useLayout";
import styles from "../styles/AudioScreenStyle";
import { colors } from "../styles/theme";

const formatDuration = (ms = 0) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

export default function AudioScreenView({
  recording,
  durationMillis,
  audioName,
  startRecording,
  stopRecording,
  pickAudioFile,
  clearAudio,
  loading,
  error,
  uploadAudio,
  audioSheets,
  onOpenSheet,
}) {
  const { wide } = useLayout();

  const recorder = (
    <View style={styles.recorder}>
      <AppText
        style={styles.timer}
        accessibilityLabel={`Duración ${formatDuration(durationMillis)}`}
      >
        {formatDuration(recording ? durationMillis : 0)}
      </AppText>
      <Pressable
        onPress={recording ? stopRecording : startRecording}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={recording ? "Detener la grabación" : "Empezar a grabar"}
        style={({ pressed }) => [
          styles.recordButton,
          recording ? styles.recordButtonOn : styles.recordButtonOff,
          pressed && styles.recordButtonPressed,
        ]}
      >
        {recording ? (
          <View style={styles.stopSquare} />
        ) : (
          <Icon name="microphone" size={36} color={colors.white} />
        )}
      </Pressable>
      <AppText variant="small" muted center>
        {recording ? "Grabando… pulsa para detener" : "Pulsa para grabar una melodía"}
      </AppText>
    </View>
  );

  const form = (
    <>
      {recorder}
      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <AppText variant="small" muted>
          o
        </AppText>
        <View style={styles.dividerLine} />
      </View>
      <Button
        title="Subir archivo (MP3, WAV, M4A)"
        icon="upload-outline"
        variant="secondary"
        onPress={pickAudioFile}
        disabled={recording || loading}
        fullWidth
      />
      {audioName ? (
        <View style={styles.file}>
          <Icon name="music-note-outline" size={22} color={colors.primary} />
          <View style={styles.fileText}>
            <AppText variant="caption" muted>
              Listo para convertir
            </AppText>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {audioName}
            </AppText>
          </View>
          <IconButton
            icon="close"
            label="Quitar el audio"
            onPress={clearAudio}
            disabled={loading}
          />
        </View>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={loading ? "Convirtiendo…" : "Convertir a partitura"}
        icon="music-note"
        size="lg"
        onPress={uploadAudio}
        disabled={!audioName}
        loading={loading}
        fullWidth
      />
      {loading && (
        <AppText variant="small" muted center>
          Puede tardar un poco. Al terminar se abre en el editor.
        </AppText>
      )}
    </>
  );

  const header = (
    <View style={styles.titleRow}>
      <AppText variant="display" accessibilityRole="header">
        Audio a partitura
      </AppText>
      <StatusChip label="Beta" tone="progress" style={styles.beta} />
    </View>
  );
  const intro = (
    <AppText muted>
      Graba una melodía (voz o un instrumento, una sola línea) o sube un archivo y la convertimos en
      partitura.
    </AppText>
  );

  if (wide) {
    return (
      <Screen maxWidth={1180}>
        <View style={styles.wideHead}>
          {header}
          {intro}
        </View>
        <View style={styles.columns}>
          <Card style={styles.mainColumn} padding={24}>
            {form}
          </Card>
          <Card style={styles.sideColumn}>
            <AppText variant="subheading" accessibilityRole="header">
              Conversiones de audio
            </AppText>
            {audioSheets.length > 0 ? (
              <View style={styles.list}>
                {audioSheets.map((sheet, index) => (
                  <SheetRow
                    key={sheet.sheet_key}
                    sheet={sheet}
                    onPress={() => onOpenSheet(sheet)}
                    last={index === audioSheets.length - 1}
                  />
                ))}
              </View>
            ) : (
              <AppText variant="small" muted>
                Aún no has convertido ningún audio.
              </AppText>
            )}
            <AppText variant="caption" muted>
              También aparecen en la biblioteca y se corrigen en el mismo editor.
            </AppText>
          </Card>
        </View>
      </Screen>
    );
  }

  return (
    <Screen safeTop>
      <View style={styles.phoneHead}>
        {header}
        {intro}
      </View>
      <Card padding={20}>{form}</Card>
      <Notice tone="info">
        Mejor en un sitio silencioso y a un tempo estable. El resultado se abre en el mismo editor.
      </Notice>
    </Screen>
  );
}
