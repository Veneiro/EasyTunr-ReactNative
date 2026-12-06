import React, { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as DocumentPicker from "expo-document-picker";

import { startConversion, waitForConversion } from "../../lib/conversions";
import { SessionExpiredError } from "../../lib/http";
import { notify } from "../../lib/notify";
import AudioScreenView from "../views/AudioScreenView";

const MIME_TYPES = { mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4" };

/**
 * Grabación o selección de un audio y conversión a MusicXML.
 * (Fuera del alcance principal del TFG: se mantiene, pero no se amplía.)
 */
export default function AudioScreen({ navigation }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const { isRecording } = useAudioRecorderState(recorder);
  // Archivo listo para subir: { uri, name, type, file? } (file solo en web).
  const [audio, setAudio] = useState(null);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const startRecording = async () => {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        notify(
          "Permiso denegado",
          "Activa el permiso de micrófono en los ajustes del dispositivo."
        );
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (error) {
      notify("Error", `No se pudo iniciar la grabación: ${error.message}`);
    }
  };

  const stopRecording = async () => {
    try {
      await recorder.stop();
      // El preset HIGH_QUALITY graba AAC en contenedor .m4a.
      setAudio({ uri: recorder.uri, name: `grabacion-${Date.now()}.m4a`, type: "audio/mp4" });
    } catch {
      notify("Error", "No se pudo detener la grabación.");
    }
  };

  const pickAudioFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: "audio/*" });
    if (result.canceled || !result.assets?.length) {
      return;
    }
    const asset = result.assets[0];
    const extension = asset.name.split(".").pop().toLowerCase();
    setAudio({
      uri: asset.uri,
      name: asset.name,
      type: asset.mimeType || MIME_TYPES[extension] || "audio/*",
      file: asset.file,
    });
  };

  const buildFormData = async () => {
    const formData = new FormData();
    if (Platform.OS === "web") {
      // En web la grabación es una URI blob: y el archivo elegido viene como File.
      const blob = audio.file || (await (await fetch(audio.uri)).blob());
      formData.append("audio", blob, audio.name);
    } else {
      formData.append("audio", { uri: audio.uri, name: audio.name, type: audio.type });
    }
    return formData;
  };

  const uploadAudio = async () => {
    if (!audio) {
      notify("Graba o selecciona un audio primero.");
      return;
    }
    setLoading(true);
    try {
      const taskId = await startConversion("/upload/audio", await buildFormData());
      const task = await waitForConversion(taskId, { isCancelled: () => !mountedRef.current });
      if (task && mountedRef.current) {
        notify("¡Audio transcrito!", "Ya puedes descargar el MusicXML desde Conversiones.");
        setAudio(null);
        navigation.navigate("Conversions");
      }
    } catch (error) {
      if (!(error instanceof SessionExpiredError)) {
        notify("Error en la conversión", error.message);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  return (
    <AudioScreenView
      recording={isRecording}
      audioName={audio?.name}
      startRecording={startRecording}
      stopRecording={stopRecording}
      pickAudioFile={pickAudioFile}
      loading={loading}
      uploadAudio={uploadAudio}
    />
  );
}
