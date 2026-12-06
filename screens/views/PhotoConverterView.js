import React from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Platform,
  ScrollView,
} from "react-native";
import styles from "../styles/PhotoConverterStyle";
import GradientBackground from "../components/GradientBackground";
import { theme } from "../styles/theme";
import AnimatedEntrance from "../components/AnimatedEntrance";

export default function PhotoConverterView({
  selected,
  name,
  setName,
  uploading,
  uploadPhase,
  elapsedSeconds,
  pickImage,
  pickPdf,
  takePhoto,
  addPhoto,
  addFromGallery,
  removePage,
  canScan,
  scanDocument,
  uploadImage,
  fileInputRef,
  cameraInputRef,
  onFileChange,
}) {
  return (
    <GradientBackground>
      <View style={styles.container}>
        <AnimatedEntrance delay={60}>
          <View style={styles.panel}>
            <Text style={styles.title}>📷 Escanear Partitura</Text>
            {uploading ? (
              <>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={styles.uploadStatusTitle}>Procesando tu partitura</Text>
                <Text style={styles.uploadStatusText}>{uploadPhase || "Trabajando..."}</Text>
                <Text style={styles.uploadElapsedText}>Tiempo transcurrido: {elapsedSeconds}s</Text>
                {elapsedSeconds >= 45 && (
                  <Text style={styles.uploadHintText}>
                    La primera conversión tarda más porque el servidor carga el modelo.
                  </Text>
                )}
              </>
            ) : (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Nombre de la partitura (opcional)"
                  value={name}
                  onChangeText={setName}
                />
                <View style={styles.buttonRow}>
                  {canScan && (
                    // Opción recomendada en móvil: el escáner del sistema recorta y endereza.
                    <TouchableOpacity style={styles.button} onPress={scanDocument}>
                      <Text style={styles.buttonText}>📑 Escanear Documento</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.button} onPress={pickImage}>
                    <Text style={styles.buttonText}>🖼️ Seleccionar Imágenes</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.button} onPress={takePhoto}>
                    <Text style={styles.buttonText}>📷 Tomar Foto</Text>
                  </TouchableOpacity>
                  {Platform.OS !== "web" && (
                    <TouchableOpacity style={styles.button} onPress={pickPdf}>
                      <Text style={styles.buttonText}>📄 Seleccionar PDF</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {Platform.OS === "web" && (
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    multiple
                    ref={fileInputRef}
                    style={{ display: "none" }}
                    onChange={onFileChange}
                  />
                )}
                {Platform.OS === "web" && (
                  // En navegadores móviles, capture abre directamente la cámara trasera.
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    ref={cameraInputRef}
                    style={{ display: "none" }}
                    onChange={onFileChange}
                  />
                )}
                {!selected && (
                  <Text style={styles.uploadHintText}>
                    Consejo: fotografía la partitura de frente, bien iluminada y sin sombras, con
                    todo el ancho de los pentagramas visible.
                  </Text>
                )}
                {selected && !selected.isPdf && !selected.pages && (
                  <Image source={{ uri: selected.uri }} style={styles.image} />
                )}
                {selected?.pages && (
                  // Varias páginas: miniaturas en orden, cada una se puede quitar.
                  <ScrollView
                    horizontal
                    style={styles.pageStrip}
                    contentContainerStyle={styles.pageStripContent}
                  >
                    {selected.pages.map((page, index) => (
                      <View key={`${page.uri}-${index}`} style={styles.pageThumb}>
                        <Image source={{ uri: page.uri }} style={styles.pageThumbImage} />
                        <Text style={styles.pageThumbNumber}>{index + 1}</Text>
                        <TouchableOpacity
                          style={styles.pageThumbRemove}
                          onPress={() => removePage(index)}
                          accessibilityLabel={`Quitar la página ${index + 1}`}
                        >
                          <Text style={styles.pageThumbRemoveText}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                )}
                {selected && !selected.isPdf && (
                  <>
                    <Text style={styles.uploadHintText}>
                      {selected.pages
                        ? `${selected.pages.length} páginas: se convertirán como una sola partitura, en este orden.`
                        : "¿La partitura tiene más páginas? Añádelas y se convertirán juntas."}
                    </Text>
                    <View style={styles.buttonRow}>
                      <TouchableOpacity
                        style={[styles.button, styles.secondaryButton]}
                        onPress={addPhoto}
                      >
                        <Text style={styles.secondaryButtonText}>📷 Añadir foto</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.button, styles.secondaryButton]}
                        onPress={addFromGallery}
                      >
                        <Text style={styles.secondaryButtonText}>🖼️ Añadir de la galería</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
                {selected?.isPdf && (
                  <View style={styles.pdfPlaceholder}>
                    <Text style={styles.pdfPlaceholderIcon}>📄</Text>
                    <Text style={styles.pdfPlaceholderText}>{selected.name}</Text>
                  </View>
                )}
                {selected && (
                  <TouchableOpacity
                    style={[styles.button, styles.uploadButton]}
                    onPress={uploadImage}
                  >
                    <Text style={styles.buttonText}>
                      {selected.isPdf
                        ? "Subir PDF"
                        : selected.pages
                          ? `Subir ${selected.pages.length} páginas`
                          : "Subir Imagen"}
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </AnimatedEntrance>
      </View>
    </GradientBackground>
  );
}
