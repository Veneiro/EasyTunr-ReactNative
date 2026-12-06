import React, { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";

import EditorLoadingOverlay from "../components/EditorLoadingOverlay";
import ExportMenu from "../components/ExportMenu";
import PageImageView from "../components/PageImageView";
import ScoreView from "../components/ScoreView.dom";
import styles from "../styles/EditorScreenStyle";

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
  onSave,
  onExport,
  exportMenu,
  onEditorEvent,
  selectedMeasure,
  selectedBox,
  pageIndex,
  onChangePage,
  editorStatus,
  openedAt,
}) {
  const { width } = useWindowDimensions();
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
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title} numberOfLines={1}>
            {name || "Partitura"}
          </Text>
          {score && <Text style={styles.subtitle}>{versionLabel(score)}</Text>}
        </View>
        {score && (
          <Pressable style={styles.headerButton} onPress={onExport}>
            <Text style={styles.headerButtonText}>Exportar</Text>
          </Pressable>
        )}
        {hasImage && (
          <Pressable style={styles.headerButton} onPress={() => setShowImage((value) => !value)}>
            <Text style={styles.headerButtonText}>
              {showImage ? "Ocultar original" : "Ver original"}
            </Text>
          </Pressable>
        )}
      </View>

      {error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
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
