/**
 * Peticiones autenticadas a la API.
 *
 * Centraliza el patrón "obtener token → añadir cabecera → cerrar sesión si el
 * servidor responde 401", para que las pantallas no tengan que repetirlo.
 */
import { apiUrl } from "./api";
import { clearAuthSession, getValidAccessToken } from "./authSession";

/** La sesión ha caducado; App.js ya habrá vuelto a la pantalla de login. */
export class SessionExpiredError extends Error {
  constructor() {
    super("Tu sesión ha caducado. Inicia sesión de nuevo.");
    this.name = "SessionExpiredError";
  }
}

/**
 * `fetch` contra la API con el token del usuario.
 * Lanza `SessionExpiredError` si no hay sesión o el servidor rechaza el token.
 */
export async function authFetch(path, options = {}) {
  const token = await getValidAccessToken();
  if (!token) {
    throw new SessionExpiredError();
  }

  const response = await fetch(apiUrl(path), {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    await clearAuthSession();
    throw new SessionExpiredError();
  }
  return response;
}

/** Como `authFetch`, pero lanza un `Error` con el mensaje del servidor si la respuesta no es 2xx. */
export async function authFetchOk(path, options = {}, fallbackMessage = "Error en el servidor.") {
  const response = await authFetch(path, options);
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, fallbackMessage));
  }
  return response;
}

/** Extrae el mensaje de error `{ message }` de una respuesta de la API. */
export async function readErrorMessage(response, fallbackMessage) {
  try {
    const data = await response.json();
    return data.message || fallbackMessage;
  } catch {
    return `${fallbackMessage} (HTTP ${response.status})`;
  }
}
