import React, { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import { startConversion, waitForConversion } from "../../lib/conversions";
import { isDocumentScannerAvailable, scanDocument as openScanner } from "../../lib/documentScanner";
import { SessionExpiredError } from "../../lib/http";
import { notify } from "../../lib/notify";
import {
  addPages,
  buildSelection,
  MAX_PAGES,
  removePage as withoutPage,
  sortByName,
} from "../../lib/pageSelection";
import { appendFile } from "../../lib/uploadFile";
import PhotoConverterView from "../views/PhotoConverterView";

/**
 * Subida de una partitura (escáner de documentos, galería, cámara o PDF) y
 * seguimiento de su conversión a MusicXML.
 *
 * En web se usan `<input type="file">` ocultos; en nativo, el escáner del sistema
 * (solo en development builds), expo-image-picker y expo-document-picker.
 */
export default function PhotoConverter({ navigation }) {
  // Archivo seleccionado: { uri, name, isPdf, file?, pages? } (file solo en web; pages si son
  // varias imágenes, que se suben como páginas de una sola partitura).
  const [selected, setSelected] = useState(null);
  const [name, setName] = useState("");
  const [uploadPhase, setUploadPhase] = useState("");
  // Momento en que empezó la subida (null = no se está subiendo) y reloj para el contador.
  const [uploadStartedAt, setUploadStartedAt] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  // Web: si lo que se elija en los <input type="file"> se añade como páginas nuevas.
  const appendRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const uploading = uploadStartedAt !== null;
  const elapsedSeconds = uploading ? Math.max(0, Math.floor((now - uploadStartedAt) / 1000)) : 0;

  // Actualiza el reloj cada segundo mientras se convierte.
  useEffect(() => {
    if (!uploading) {
      return undefined;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [uploading]);

  const buildFormData = async () => {
    const formData = new FormData();
    // Un escaneo de varias páginas se sube como varios `photo`, en orden.
    for (const page of selected.pages || [selected]) {
      await appendFile(formData, "photo", page);
    }
    const displayName = name.trim() || selected.name;
    formData.append("name", displayName);
    return formData;
  };

  const uploadImage = async () => {
    if (!selected) {
      notify("Selecciona una imagen o PDF primero.");
      return;
    }

    setUploadStartedAt(Date.now());
    setNow(Date.now());
    setUploadPhase("Subiendo archivo...");
    try {
      const taskId = await startConversion("/upload/photo", await buildFormData());
      setUploadPhase("Reconociendo la partitura con el modelo...");
      const task = await waitForConversion(taskId, {
        onProgress: setUploadPhase,
        isCancelled: () => !mountedRef.current,
      });
      if (task && mountedRef.current) {
        // Si alguna página no se pudo leer (portada, página en blanco), el mensaje lo dice.
        notify(
          "¡Partitura transcrita!",
          task.result?.skipped_pages?.length
            ? task.message
            : "Ya puedes descargar el MusicXML desde Conversiones."
        );
        setSelected(null);
        setName("");
        navigation.navigate("Conversions");
      }
    } catch (error) {
      if (!(error instanceof SessionExpiredError)) {
        notify("Error en la conversión", error.message);
      }
    } finally {
      if (mountedRef.current) {
        setUploadStartedAt(null);
        setUploadPhase("");
      }
    }
  };

  /**
   * Selecciona uno o varios archivos (varias imágenes = páginas de una partitura).
   * Con `append`, se añaden detrás de las páginas ya elegidas (otra foto, más de la galería).
   */
  const selectFiles = (files, append = false) => {
    const { selected: selection, error } = append
      ? addPages(selected, files)
      : buildSelection(files);
    if (error) {
      notify("Selección no válida", error);
    } else if (selection) {
      setSelected(selection);
    }
  };

  const removePage = (index) => setSelected(withoutPage(selected, index).selected);

  const nativeAssetFile = (asset, index) => ({
    uri: asset.uri,
    name:
      asset.fileName || asset.uri.split("/").pop() || `partitura-${Date.now()}-${index + 1}.jpg`,
    isPdf: false,
  });

  // `append === true` y no solo «verdadero»: como onPress, recibiría el evento.
  const pickImage = async (append = false) => {
    if (Platform.OS === "web") {
      appendRef.current = append === true;
      fileInputRef.current?.click();
      return;
    }
    const { status, canAskAgain } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      notify(
        "Permiso denegado",
        canAskAgain
          ? "Necesitamos permiso para acceder a la galería."
          : "Activa el permiso de galería en los ajustes del sistema para poder seleccionar imágenes."
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      // Varias imágenes = varias páginas, en el orden en que se tocan. El selector no
      // permite recortar con selección múltiple; para recortar está el escáner.
      allowsMultipleSelection: true,
      orderedSelection: true,
      selectionLimit: MAX_PAGES,
      quality: 1,
    });
    if (!result.canceled && result.assets?.length) {
      selectFiles(result.assets.map(nativeAssetFile), append === true);
    }
  };

  const takePhoto = async (append = false) => {
    if (Platform.OS === "web") {
      appendRef.current = append === true;
      cameraInputRef.current?.click();
      return;
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      notify("Necesitamos permiso para usar la cámara.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 1 });
    if (!result.canceled && result.assets?.length) {
      selectFiles([nativeAssetFile(result.assets[0], 0)], append === true);
    }
  };

  const scanDocument = async () => {
    try {
      const pages = await openScanner();
      if (pages) {
        // Las páginas en el orden en que se escanearon; la primera hace de vista previa.
        selectFiles(pages.map((page) => ({ ...page, isPdf: false })));
      }
    } catch (error) {
      notify("No se pudo escanear", error.message);
    }
  };

  const pickPdf = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/pdf",
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets?.length) {
      const asset = result.assets[0];
      selectFiles([{ uri: asset.uri, name: asset.name || "partitura.pdf", isPdf: true }]);
    }
  };

  // Web: cambio en cualquiera de los <input type="file"> ocultos. Con varias imágenes, el
  // navegador no dice en qué orden se eligieron: se ordenan por nombre (foto1, foto2…).
  const onFileChange = (event) => {
    const files = sortByName(
      Array.from(event.target.files || []).map((file) => {
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        return { uri: isPdf ? null : URL.createObjectURL(file), name: file.name, isPdf, file };
      })
    );
    selectFiles(files, appendRef.current);
    appendRef.current = false;
    // Permite volver a elegir el mismo archivo.
    event.target.value = "";
  };

  return (
    <PhotoConverterView
      selected={selected}
      name={name}
      setName={setName}
      uploading={uploading}
      uploadPhase={uploadPhase}
      elapsedSeconds={elapsedSeconds}
      pickImage={() => pickImage(false)}
      pickPdf={pickPdf}
      takePhoto={() => takePhoto(false)}
      addPhoto={() => takePhoto(true)}
      addFromGallery={() => pickImage(true)}
      removePage={removePage}
      canScan={isDocumentScannerAvailable}
      scanDocument={scanDocument}
      uploadImage={uploadImage}
      fileInputRef={fileInputRef}
      cameraInputRef={cameraInputRef}
      onFileChange={onFileChange}
    />
  );
}
