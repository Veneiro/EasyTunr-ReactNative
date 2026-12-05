/**
 * Descarga de imágenes protegidas por JWT.
 *
 * Los archivos de /uploads/* exigen token, y `<Image source={{ uri }}>` no envía
 * la cabecera Authorization en web. Se descarga la imagen con el token y se
 * convierte a data URI, que funciona igual en web y en nativo.
 */
import { authFetchOk } from "./http";

// Caché en memoria por ruta: evita descargar dos veces la misma miniatura.
const cache = new Map();

function blobToDataUri(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/** Devuelve (con caché) la imagen de la ruta `path` de la API como data URI. */
export function fetchAuthImageDataUri(path) {
  if (cache.has(path)) {
    return cache.get(path);
  }

  const promise = authFetchOk(path, {}, "No se pudo cargar la imagen.")
    .then((response) => response.blob())
    .then(blobToDataUri);

  cache.set(path, promise);
  promise.catch(() => cache.delete(path));
  return promise;
}
