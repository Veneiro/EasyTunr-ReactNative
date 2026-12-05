import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import styles from "../styles/AudioScreenStyle";
import GradientBackground from "../components/GradientBackground";
import { theme } from "../styles/theme";
import AnimatedEntrance from "../components/AnimatedEntrance";

export default function AudioScreenView({
  recording,
  audioName,
  startRecording,
  stopRecording,
  pickAudioFile,
  uploadAudio,
  loading,
}) {
  return (
    <GradientBackground>
      <View style={styles.container}>
        <View style={styles.content}>
          <AnimatedEntrance delay={60}>
            <View style={styles.panel}>
              <Text style={styles.title}>🎤 Convertir Audio a MusicXML</Text>
              <Text style={styles.subtitle}>
                Graba un audio o selecciona un archivo para convertirlo en partitura.
              </Text>
              <View style={styles.buttonRow}>
                <TouchableOpacity
                  style={[styles.button, recording ? styles.buttonActive : null]}
                  onPress={recording ? stopRecording : startRecording}
                >
                  <Text style={styles.buttonText}>
                    {recording ? "⏹ Detener Grabación" : "🎙 Grabar Audio"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.button} onPress={pickAudioFile}>
                  <Text style={styles.buttonText}>📁 Seleccionar Archivo</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={[
                  styles.convertButton,
                  !audioName || loading ? styles.convertButtonDisabled : null,
                ]}
                onPress={uploadAudio}
                disabled={!audioName || loading}
              >
                <Text style={styles.convertButtonText}>🎼 Convertir a MusicXML</Text>
              </TouchableOpacity>
              {loading && (
                <ActivityIndicator
                  size="large"
                  color={theme.colors.primary}
                  style={{ marginTop: 16 }}
                />
              )}
              {audioName && (
                <View style={styles.fileInfo}>
                  <Text style={styles.fileLabel}>Archivo listo:</Text>
                  <Text style={styles.fileName}>{audioName}</Text>
                </View>
              )}
            </View>
          </AnimatedEntrance>
        </View>
      </View>
    </GradientBackground>
  );
}
