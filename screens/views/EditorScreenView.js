import React, { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import EditorLoadingOverlay from "../components/EditorLoadingOverlay";
import ExportMenu from "../components/ExportMenu";
import PageImageView from "../components/PageImageView";
import ScoreView from "../components/ScoreView.dom";
import AppText from "../components/ui/AppText";
import Button from "../components/ui/Button";
import IconButton from "../components/ui/IconButton";
import useLayout from "../components/ui/useLayout";
import styles from "../styles/EditorScreenStyle";
import { colors } from "../styles/theme";

/** A partir de este ancho la imagen va al lado del editor; por debajo, debajo. */
const SIDE_BY_SIDE_MIN_WIDTH = 900;

/** "Salida del OMR (copisteria)" o "Versión 2", según la versión abierta. */
const versionLabel = (score) =>
  score.version > 0
    ? `Versión ${score.version}`
    : `Salida del OMR${score.engine ? ` (${score.engine})` : ""}`;

export default function EditorScreenView({
  name,
  score,
  error,
  onBack,
  onSave,
  onExport,
  exportRequest,
  exportMenu,
  onEditorEvent,
  selectedMeasure,
  selectedBox,
  pageIndex,
  onChangePage,
  editorStatus,
  openedAt,
}) {
  const { width, wide } = useLayout();
  const insets = useSafeAreaInsets();
  const sideBySide = width >= SIDE_BY_SIDE_MIN_WIDTH;
  // En móvil la imagen ocupa sitio: se puede ocultar.
  const [showImage, setShowImage] = useState(true);
  const images = score?.images || [];
  const hasImage = images.length > 0;
  const page = Math.min(pageIndex, Math.max(0, images.length - 1));
  // Tamaño de la página en los píxeles de las cajas (`page` en las conversiones de una sola página).
  const pageSize =
    score?.confidence?.pages?.[page] || (page === 0 ? score?.confidence?.page : null);

  const editor = score && (
    <View style={styles.editor}>
      <ScoreView
        musicxml={score.musicxml}
        original={score.original_musicxml}
        confidence={score.confidence}
        review={score.review}
        exportRequest={exportRequest}
        onSave={onSave}
        onEvent={onEditorEvent}
        dom={{ style: { flex: 1 } }}
      />
      <EditorLoadingOverlay
        phase={editorStatus.phase}
        message={editorStatus.message}
        since={openedAt}
      />
    </View>
  );
  const image = hasImage && showImage && (
    <View style={sideBySide ? styles.imageSide : styles.imageBelow}>
      <PageImageView
        path={images[page]}
        page={pageSize}
        box={selectedBox}
        label={selectedMeasure ? `compás ${selectedMeasure}` : null}
        pageIndex={page}
        pageCount={images.length}
        onChangePage={onChangePage}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton
          icon="chevron-left"
          label="Volver"
          onPress={onBack}
          variant="onDark"
          iconSize={26}
        />
        <View style={styles.headerText}>
          <AppText variant="subheading" color={colors.white} numberOfLines={1}>
            {name || "Partitura"}
          </AppText>
          {score && (
            <AppText variant="caption" color={colors.inkText} numberOfLines={1}>
              {versionLabel(score)}
            </AppText>
          )}
        </View>
        {hasImage &&
          (wide ? (
            <Button
              title={showImage ? "Ocultar original" : "Ver original"}
              icon={showImage ? "eye-off-outline" : "eye-outline"}
              variant="onDark"
              size="sm"
              onPress={() => setShowImage((value) => !value)}
            />
          ) : (
            <IconButton
              icon={showImage ? "eye-off-outline" : "eye-outline"}
              label={showImage ? "Ocultar el original" : "Ver el original"}
              onPress={() => setShowImage((value) => !value)}
              variant="onDark"
            />
          ))}
        {score &&
          (wide ? (
            <Button
              title="Exportar"
              icon="download-outline"
              variant="onDark"
              size="sm"
              onPress={onExport}
            />
          ) : (
            <IconButton
              icon="download-outline"
              label="Exportar"
              onPress={onExport}
              variant="onDark"
            />
          ))}
      </View>

      {error ? (
        <View style={styles.center}>
          <AppText style={styles.error}>{error}</AppText>
          <Button title="Volver a la biblioteca" variant="secondary" onPress={onBack} />
        </View>
      ) : !score ? (
        <View style={styles.center}>
          <EditorLoadingOverlay phase="opening" since={openedAt} />
        </View>
      ) : (
        <View style={sideBySide ? styles.bodyRow : styles.bodyColumn}>
          {sideBySide && image}
          {editor}
          {!sideBySide && image}
        </View>
      )}
      <ExportMenu {...exportMenu} />
    </View>
  );
}
