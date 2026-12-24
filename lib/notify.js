/**
 * Avisos y confirmaciones multiplataforma.
 *
 * `Alert.alert` no hace nada en react-native-web, así que en web se usan los
 * diálogos nativos del navegador.
 */
import { Alert, Platform } from "react-native";

/** Muestra un aviso con título y mensaje opcional. */
export function notify(title, message = "") {
  if (Platform.OS === "web") {
    window.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

/** Pide confirmación al usuario. Resuelve `true` si acepta. */
export function confirm(title, message, confirmText = "Aceptar") {
  if (Platform.OS === "web") {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },
      { text: confirmText, style: "destructive", onPress: () => resolve(true) },
    ]);
  });
}
