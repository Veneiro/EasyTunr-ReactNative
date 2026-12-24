import React, { useEffect, useRef, useState } from "react";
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
import { sheetName } from "../../lib/sheetInfo";
import { appendFile } from "../../lib/uploadFile";
import useSheets from "../../lib/useSheets";
import AudioScreenView from "../views/AudioScreenView";

const MIME_TYPES = { mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4" };

/**
 * Grabación o selección de un audio y conversión a MusicXML; al terminar se abre
 * en el editor. En pantalla ancha muestra también las conversiones de audio.
 * (Fuera del alcance principal del TFG, D2: se mantiene, pero no se amplía.)
 */
export default function AudioScreen({ navigation }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const { isRecording, durationMillis } = useAudioRecorderState(recorder);
  const { sheets } = useSheets();
  // Archivo listo para subir: { uri, name, type, file? } (file solo en web).
  const [audio, setAudio] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const startRecording = async () => {
    setError(null);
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
    setError(null);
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
    await appendFile(formData, "audio", audio);
    return formData;
  };

  const uploadAudio = async () => {
    if (!audio) {
      notify("Graba o selecciona un audio primero.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const taskId = await startConversion("/upload/audio", await buildFormData());
      const task = await waitForConversion(taskId, { isCancelled: () => !mountedRef.current });
      if (task && mountedRef.current) {
        setAudio(null);
        const sheetKey = task.result?.sheet_key;
        if (sheetKey) {
          navigation.navigate("Editor", { sheetKey, name: audio.name });
        } else {
          notify("¡Audio transcrito!", "Ya está en la biblioteca.");
          navigation.navigate("Conversions");
        }
      }
    } catch (uploadError) {
      if (!(uploadError instanceof SessionExpiredError) && mountedRef.current) {
        setError(uploadError.message);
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
      durationMillis={durationMillis}
      audioName={audio?.name}
      startRecording={startRecording}
      stopRecording={stopRecording}
      pickAudioFile={pickAudioFile}
      clearAudio={() => setAudio(null)}
      loading={loading}
      error={error}
      uploadAudio={uploadAudio}
      audioSheets={sheets.filter((sheet) => sheet.type === "audio")}
      onOpenSheet={(sheet) =>
        navigation.navigate("Editor", { sheetKey: sheet.sheet_key, name: sheetName(sheet) })
      }
    />
  );
}
