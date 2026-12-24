import React from "react";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, View } from "react-native";

import DropZone from "../components/DropZone";
import AppText from "../components/ui/AppText";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Icon from "../components/ui/Icon";
import IconButton from "../components/ui/IconButton";
import Notice from "../components/ui/Notice";
import PageTitle from "../components/ui/PageTitle";
import Screen from "../components/ui/Screen";
import ScreenHeader from "../components/ui/ScreenHeader";
import StatusChip from "../components/ui/StatusChip";
import TextField from "../components/ui/TextField";
import useLayout from "../components/ui/useLayout";
import styles from "../styles/PhotoConverterStyle";
import { colors } from "../styles/theme";

const TIPS = [
  "Fotografía de frente, con luz uniforme y sin sombras.",
  "Que se vea todo el ancho de los pentagramas.",
  "Un PDF limpio da mejores resultados que una foto.",
  "Las páginas se unen en el orden en que aparecen.",
];

/** A partir de aquí se explica por qué tarda. */
const SLOW_AFTER_SECONDS = 45;

function Tips({ compact }) {
  return (
    <Card padding={compact ? 16 : 20}>
      <AppText variant="subheading" accessibilityRole="header">
        Para mejores resultados
      </AppText>
      <View style={styles.tips}>
        {TIPS.map((tip) => (
          <View key={tip} style={styles.tip}>
            <Icon name="check" size={18} color={colors.success} />
            <AppText variant="small" style={styles.tipText}>
              {tip}
            </AppText>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Origen de las páginas (escáner, cámara, galería, PDF) como tarjeta pulsable. */
function SourceOption({ icon, title, text, badge, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${text}`}
      style={({ pressed }) => [styles.source, pressed && styles.sourcePressed]}
    >
      <View style={styles.sourceIcon}>
        <Icon name={icon} size={24} color={colors.primary} />
      </View>
      <View style={styles.sourceText}>
        <View style={styles.sourceTitle}>
          <AppText variant="bodyStrong">{title}</AppText>
          {badge ? <StatusChip label={badge} tone="progress" /> : null}
        </View>
        <AppText variant="small" muted>
          {text}
        </AppText>
      </View>
      <Icon name="chevron-right" size={20} color={colors.subtle} />
    </Pressable>
  );
}

/** Páginas elegidas: vista previa (una imagen), miniaturas numeradas (varias) o el PDF. */
function Selection({ selected, removePage, addPhoto, addFromGallery, wide }) {
  if (selected.isPdf) {
    return (
      <View style={styles.pdf}>
        <Icon name="file-pdf-box" size={44} color={colors.primary} />
        <AppText variant="bodyStrong" numberOfLines={2} center>
          {selected.name}
        </AppText>
        <AppText variant="small" muted center>
          Cada página del PDF se convierte por separado y se unen en una sola partitura.
        </AppText>
      </View>
    );
  }
  const pages = selected.pages || [selected];
  const thumbSize = wide ? { width: 120, height: 156 } : { width: 92, height: 120 };
  return (
    <View style={styles.selection}>
      {pages.length === 1 ? (
        <View style={styles.preview}>
          <Image
            source={{ uri: pages[0].uri }}
            style={styles.previewImage}
            resizeMode="contain"
            accessibilityLabel="Vista previa de la página"
          />
        </View>
      ) : (
        <ScrollView horizontal contentContainerStyle={styles.strip}>
          {pages.map((page, index) => (
            <View key={`${page.uri}-${index}`} style={[styles.thumb, thumbSize]}>
              <Image source={{ uri: page.uri }} style={styles.thumbImage} resizeMode="cover" />
              <View style={styles.thumbNumber}>
                <AppText variant="caption" color={colors.white} style={styles.thumbNumberText}>
                  {index + 1}
                </AppText>
              </View>
              <IconButton
                icon="close"
                label={`Quitar la página ${index + 1}`}
                onPress={() => removePage(index)}
                variant="onDark"
                size={32}
                iconSize={18}
                style={styles.thumbRemove}
              />
            </View>
          ))}
        </ScrollView>
      )}
      <AppText variant="small" muted>
        {pages.length > 1
          ? `${pages.length} páginas: se convertirán como una sola partitura, en este orden.`
          : "¿La partitura tiene más páginas? Añádelas y se convertirán juntas."}
      </AppText>
      <View style={styles.row}>
        <Button
          title="Añadir foto"
          icon="camera-outline"
          variant="secondary"
          size="sm"
          onPress={addPhoto}
        />
        <Button
          title={Platform.OS === "web" ? "Añadir imágenes" : "Añadir de la galería"}
          icon="image-multiple-outline"
          variant="secondary"
          size="sm"
          onPress={addFromGallery}
        />
      </View>
    </View>
  );
}

/** Conversión en curso: pasos, páginas y tiempo. */
function Processing({ uploadPhase, step, progress, elapsedSeconds, onOpenLibrary }) {
  const pages = progress?.total > 1 ? progress : null;
  const steps = [
    { key: "upload", label: "Subir el archivo" },
    {
      key: "convert",
      label: "Reconocer la partitura",
      detail: pages ? `pág. ${Math.min(pages.done + 1, pages.total)}/${pages.total}` : null,
    },
    { key: "finish", label: "Generar el MusicXML" },
  ];
  const activeIndex = step === "upload" ? 0 : 1;
  const minutes = Math.floor(elapsedSeconds / 60);
  const clock = `${minutes}:${String(elapsedSeconds % 60).padStart(2, "0")}`;

  return (
    <View style={styles.centered} accessibilityLiveRegion="polite">
      <View style={styles.processingCircle}>
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText variant="small" muted style={styles.clock}>
          {clock}
        </AppText>
      </View>
      <View style={styles.centerText}>
        <AppText variant="title" center accessibilityRole="header">
          {step === "upload" ? "Subiendo la partitura…" : "Leyendo las notas…"}
        </AppText>
        <AppText muted center>
          {uploadPhase}
        </AppText>
      </View>
      {pages && (
        <View
          style={styles.progressTrack}
          accessibilityLabel={`Página ${pages.done + 1} de ${pages.total}`}
        >
          <View style={[styles.progressFill, { width: `${(pages.done / pages.total) * 100}%` }]} />
        </View>
      )}
      <Card padding={18} style={styles.steps}>
        {steps.map((item, index) => {
          const done = index < activeIndex;
          const active = index === activeIndex;
          return (
            <View key={item.key} style={styles.step}>
              <View style={[styles.stepDot, done && styles.stepDone, active && styles.stepActive]}>
                {done ? (
                  <Icon name="check-bold" size={14} color={colors.white} />
                ) : active ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : null}
              </View>
              <AppText
                variant={active ? "bodyStrong" : "body"}
                color={active ? colors.primaryText : done ? colors.text : colors.muted}
                style={styles.stepLabel}
              >
                {item.label}
              </AppText>
              {item.detail && active ? (
                <AppText variant="smallStrong" color={colors.primaryText}>
                  {item.detail}
                </AppText>
              ) : null}
            </View>
          );
        })}
      </Card>
      {elapsedSeconds >= SLOW_AFTER_SECONDS && (
        <Notice tone="info" icon="clock-outline" style={styles.wideBlock}>
          La primera conversión tarda más porque el servidor carga el modelo.
        </Notice>
      )}
      <Notice tone="info" style={styles.wideBlock}>
        Puedes seguir usando la app: la conversión continúa y la partitura aparecerá en la
        biblioteca.
      </Notice>
      <Button
        title="Ir a la biblioteca"
        variant="secondary"
        onPress={onOpenLibrary}
        fullWidth
        style={styles.wideBlock}
      />
    </View>
  );
}

function Done({ result, onOpenResult, onReset, onOpenLibrary }) {
  const skipped = result.skippedPages;
  return (
    <View style={styles.centered}>
      <View style={[styles.resultCircle, styles.resultOk]}>
        <Icon name="check-bold" size={44} color={colors.successText} />
      </View>
      <View style={styles.centerText}>
        <AppText variant="title" center accessibilityRole="header">
          Partitura lista
        </AppText>
        <AppText muted center>
          «{result.name}» ya está en la biblioteca. Revísala: los compases dudosos aparecen
          marcados.
        </AppText>
      </View>
      {skipped.length > 0 && (
        <Notice tone="warn" style={styles.wideBlock}>
          {result.message}
        </Notice>
      )}
      <View style={styles.actions}>
        <Button
          title="Revisar ahora"
          icon="pencil-outline"
          size="lg"
          onPress={onOpenResult}
          fullWidth
        />
        <Button title="Convertir otra" variant="secondary" size="lg" onPress={onReset} fullWidth />
        <Button title="Ir a la biblioteca" variant="ghost" onPress={onOpenLibrary} />
      </View>
    </View>
  );
}

function Failed({ message, onRetry, onReset }) {
  return (
    <View style={styles.centered}>
      <View style={[styles.resultCircle, styles.resultError]}>
        <Icon name="alert-outline" size={44} color={colors.dangerText} />
      </View>
      <View style={styles.centerText}>
        <AppText variant="title" center accessibilityRole="header">
          No se pudo convertir
        </AppText>
        <AppText muted center>
          {message}
        </AppText>
      </View>
      <Card padding={16} style={styles.wideBlock}>
        <AppText variant="overline" muted>
          Prueba esto
        </AppText>
        {[
          "Apoya el móvil o el papel para que no se mueva.",
          "Busca luz uniforme, sin la sombra de tu mano.",
          "Usa el escáner o un PDF: recortan y enderezan la página.",
        ].map((tip) => (
          <View key={tip} style={styles.tip}>
            <Icon name="check" size={18} color={colors.success} />
            <AppText variant="small" style={styles.tipText}>
              {tip}
            </AppText>
          </View>
        ))}
      </Card>
      <View style={styles.actions}>
        <Button title="Volver a intentarlo" icon="restore" size="lg" onPress={onRetry} fullWidth />
        <Button
          title="Elegir otros archivos"
          variant="secondary"
          size="lg"
          onPress={onReset}
          fullWidth
        />
      </View>
    </View>
  );
}

export default function PhotoConverterView(props) {
  const {
    selected,
    name,
    setName,
    uploading,
    result,
    conversionError,
    pickImage,
    pickPdf,
    takePhoto,
    canScan,
    scanDocument,
    uploadImage,
    onReset,
    onBack,
    onDropFiles,
    fileInputRef,
    cameraInputRef,
    onFileChange,
  } = props;
  const { wide } = useLayout();
  const isWeb = Platform.OS === "web";

  // Inputs ocultos de la web (galería/archivos y cámara del navegador del móvil).
  const webInputs = isWeb && (
    <>
      <input
        type="file"
        accept="image/*,application/pdf"
        multiple
        ref={fileInputRef}
        style={{ display: "none" }}
        onChange={onFileChange}
      />
      {/* En navegadores móviles, capture abre directamente la cámara trasera. */}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        ref={cameraInputRef}
        style={{ display: "none" }}
        onChange={onFileChange}
      />
    </>
  );

  const pageCount = selected?.pages?.length || 1;
  const convertTitle = selected?.isPdf
    ? "Convertir PDF"
    : pageCount > 1
      ? `Convertir ${pageCount} páginas`
      : "Convertir";

  // Estado actual de la pantalla.
  let body;
  let footer = null;
  if (uploading) {
    body = <Processing {...props} />;
  } else if (result) {
    body = <Done {...props} />;
  } else if (conversionError) {
    body = <Failed message={conversionError} onRetry={uploadImage} onReset={onReset} />;
  } else if (selected) {
    const selection = (
      <Card padding={wide ? 24 : 16}>
        <TextField
          label="Nombre de la partitura"
          placeholder={selected.name}
          value={name}
          onChangeText={setName}
          hint="Opcional. Si lo dejas vacío, se usa el nombre del archivo."
        />
        <Selection {...props} wide={wide} />
        {wide && (
          <View style={styles.row}>
            <Button title={convertTitle} icon="arrow-right" size="lg" onPress={uploadImage} />
            <Button title="Elegir otros archivos" variant="ghost" onPress={onReset} />
          </View>
        )}
      </Card>
    );
    body = wide ? (
      <View style={styles.columns}>
        <View style={styles.mainColumn}>{selection}</View>
        <View style={styles.sideColumn}>
          <Tips />
        </View>
      </View>
    ) : (
      <>
        {selection}
        <Button title="Elegir otros archivos" variant="ghost" onPress={onReset} />
      </>
    );
    if (!wide) {
      footer = (
        <Button
          title={convertTitle}
          iconRight="arrow-right"
          size="lg"
          onPress={uploadImage}
          fullWidth
        />
      );
    }
  } else if (wide) {
    body = (
      <View style={styles.columns}>
        <DropZone onFiles={onDropFiles} style={styles.mainColumn}>
          {(over) => (
            <View style={[styles.drop, over && styles.dropOver]}>
              <View style={styles.dropIcon}>
                <Icon name="cloud-upload-outline" size={32} color={colors.primary} />
              </View>
              <AppText variant="title" center>
                {isWeb ? "Arrastra aquí fotos o un PDF" : "Elige fotos o un PDF"}
              </AppText>
              <AppText muted center>
                JPG o PNG (varias imágenes se unen en una partitura) o PDF de varias páginas.
              </AppText>
              <View style={styles.row}>
                <Button title="Elegir archivos" icon="folder-music-outline" onPress={pickImage} />
                {!isWeb && (
                  <Button
                    title="Importar PDF"
                    icon="file-pdf-box"
                    variant="secondary"
                    onPress={pickPdf}
                  />
                )}
              </View>
            </View>
          )}
        </DropZone>
        <View style={styles.sideColumn}>
          <Tips />
        </View>
      </View>
    );
  } else {
    body = (
      <>
        <AppText muted>
          Elige cómo quieres traer la partitura. Puedes juntar varias páginas en una sola.
        </AppText>
        <View style={styles.sources}>
          {canScan && (
            <SourceOption
              icon="line-scan"
              title="Escanear documento"
              text="Recorta y endereza la página solo"
              badge="Recomendado"
              onPress={scanDocument}
            />
          )}
          <SourceOption
            icon="camera-outline"
            title="Hacer una foto"
            text="Con la cámara del móvil"
            onPress={takePhoto}
          />
          <SourceOption
            icon="image-multiple-outline"
            title={isWeb ? "Elegir fotos o PDF" : "Elegir de la galería"}
            text={isWeb ? "Desde tus archivos" : "Una o varias imágenes, en orden"}
            onPress={pickImage}
          />
          {!isWeb && (
            <SourceOption
              icon="file-pdf-box"
              title="Importar PDF"
              text="De una o varias páginas"
              onPress={pickPdf}
            />
          )}
        </View>
        <Tips compact />
      </>
    );
  }

  const title = uploading
    ? "Convirtiendo"
    : result
      ? "Conversión terminada"
      : conversionError
        ? "Error en la conversión"
        : selected
          ? "Revisar páginas"
          : "Nueva conversión";

  return (
    <Screen
      maxWidth={wide ? 1180 : undefined}
      header={!wide ? <ScreenHeader title={title} onBack={onBack} /> : null}
      footer={footer}
      safeBottom
    >
      {wide && <PageTitle title={title} />}
      {body}
      {webInputs}
    </Screen>
  );
}
