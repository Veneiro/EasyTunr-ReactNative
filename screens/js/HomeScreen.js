import React, { useCallback } from "react";
import { Platform } from "react-native";

import { isDocumentScannerAvailable } from "../../lib/documentScanner";
import { displayName, greeting, useSession } from "../../lib/session";
import { countSheets, recentSheets, sheetStatus } from "../../lib/sheetInfo";
import useSheets from "../../lib/useSheets";
import HomeScreenView from "../views/HomeScreenView";

/**
 * Inicio: accesos directos para convertir (escanear, fotos, PDF, audio) y las
 * partituras recientes y sin revisar.
 */
export default function HomeScreen({ navigation }) {
  const { email } = useSession();
  const { sheets, loading, error } = useSheets();

  // Abre la nueva conversión y, si se indica, lanza directamente el escáner o un selector.
  const startConversion = useCallback(
    (start) => navigation.navigate("Photo", start ? { start, at: Date.now() } : undefined),
    [navigation]
  );

  const openSheet = useCallback(
    (sheet) => {
      if (!sheet.musicxml) {
        navigation.navigate("Conversions");
        return;
      }
      navigation.navigate("Editor", { sheetKey: sheet.sheet_key, name: sheet.name });
    },
    [navigation]
  );

  return (
    <HomeScreenView
      name={displayName(email)}
      greeting={greeting()}
      loading={loading}
      error={error}
      counts={countSheets(sheets)}
      recent={recentSheets(sheets, 5)}
      pending={recentSheets(
        // Por revisar: las que no se han abierto y las que aún tienen avisos.
        sheets.filter((sheet) => ["pending", "reviewing"].includes(sheetStatus(sheet).key)),
        4
      )}
      canScan={isDocumentScannerAvailable}
      isWeb={Platform.OS === "web"}
      onStart={startConversion}
      onOpenSheet={openSheet}
      onOpenLibrary={() => navigation.navigate("Conversions")}
      onOpenAudio={() => navigation.navigate("Audio")}
      onOpenAccount={() => navigation.navigate("Account")}
    />
  );
}
