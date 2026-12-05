/**
 * Sesión del usuario: token JWT guardado en AsyncStorage, renovación automática
 * antes de que caduque y cierre por inactividad.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiUrl } from "./api";

const TOKEN_KEY = "token";
const EXPIRES_AT_KEY = "tokenExpiresAt";
const LAST_ACTIVITY_KEY = "lastActivityAt";

const DEFAULT_EXPIRES_IN_SECONDS = 600;
// Se renueva el token cuando le queda menos de este tiempo.
const REFRESH_THRESHOLD_MS = 2 * 60 * 1000;
// Tras este tiempo sin interacción la sesión se cierra.
export const IDLE_LIMIT_MS = 10 * 60 * 1000;
// Evita escribir en el almacenamiento en cada toque o movimiento del ratón.
const ACTIVITY_WRITE_INTERVAL_MS = 15 * 1000;

let lastActivityWrite = 0;
let refreshPromise = null;
const clearedListeners = new Set();

function toTimestamp(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isExpired(session, now = Date.now()) {
  return Boolean(session.expiresAt && session.expiresAt <= now);
}

function isIdle(session, now = Date.now()) {
  return Boolean(session.lastActivityAt && now - session.lastActivityAt > IDLE_LIMIT_MS);
}

/** Lee la sesión guardada: `{ token, expiresAt, lastActivityAt }` (timestamps en ms). */
export async function getAuthSession() {
  const [[, token], [, expiresAt], [, lastActivityAt]] = await AsyncStorage.multiGet([
    TOKEN_KEY,
    EXPIRES_AT_KEY,
    LAST_ACTIVITY_KEY,
  ]);
  return {
    token: token || null,
    expiresAt: toTimestamp(expiresAt),
    lastActivityAt: toTimestamp(lastActivityAt),
  };
}

/** Indica si la sesión ha caducado o lleva demasiado tiempo inactiva. */
export function isSessionStale(session) {
  return isExpired(session) || isIdle(session);
}

export async function saveAuthSession(token, expiresInSeconds = DEFAULT_EXPIRES_IN_SECONDS) {
  const now = Date.now();
  lastActivityWrite = now;
  await AsyncStorage.multiSet([
    [TOKEN_KEY, token],
    [EXPIRES_AT_KEY, String(now + Number(expiresInSeconds) * 1000)],
    [LAST_ACTIVITY_KEY, String(now)],
  ]);
}

/** Borra la sesión y avisa a los suscriptores (App.js vuelve a la pantalla de login). */
export async function clearAuthSession() {
  lastActivityWrite = 0;
  await AsyncStorage.multiRemove([TOKEN_KEY, EXPIRES_AT_KEY, LAST_ACTIVITY_KEY]);
  clearedListeners.forEach((listener) => listener());
}

/** Suscribe `listener` al cierre de sesión. Devuelve la función para cancelar la suscripción. */
export function onAuthSessionCleared(listener) {
  clearedListeners.add(listener);
  return () => clearedListeners.delete(listener);
}

/** Registra actividad del usuario (con un límite de escrituras por intervalo). */
export async function markAuthActivity() {
  const now = Date.now();
  if (now - lastActivityWrite < ACTIVITY_WRITE_INTERVAL_MS) {
    return;
  }
  lastActivityWrite = now;
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token) {
    await AsyncStorage.setItem(LAST_ACTIVITY_KEY, String(now));
  }
}

/** Indica si toca renovar el token: está a punto de caducar y el usuario sigue activo. */
export async function shouldRefreshSession() {
  const session = await getAuthSession();
  if (!session.token || isSessionStale(session)) {
    return false;
  }
  // Las sesiones antiguas sin fecha de caducidad se renuevan para obtener una.
  return !session.expiresAt || session.expiresAt - Date.now() <= REFRESH_THRESHOLD_MS;
}

async function requestRefresh(currentToken) {
  try {
    const response = await fetch(apiUrl("/auth/refresh"), {
      method: "POST",
      headers: { Authorization: `Bearer ${currentToken}` },
    });

    if (response.status === 401 || response.status === 404) {
      await clearAuthSession();
      return null;
    }
    if (!response.ok) {
      return currentToken;
    }

    const data = await response.json();
    if (!data.token) {
      return currentToken;
    }
    await saveAuthSession(data.token, data.token_expires_in_seconds || DEFAULT_EXPIRES_IN_SECONDS);
    return data.token;
  } catch (error) {
    // Fallo de red: se sigue usando el token actual hasta que caduque de verdad.
    console.warn("No se pudo renovar la sesión:", error);
    return currentToken;
  }
}

/**
 * Renueva el token si está a punto de caducar (o siempre, con `force`).
 * Devuelve el token a usar, o `null` si no hay sesión válida.
 */
export async function refreshAuthSessionIfNeeded(force = false) {
  const session = await getAuthSession();
  if (!session.token) {
    return null;
  }
  if (isExpired(session)) {
    await clearAuthSession();
    return null;
  }
  if (!force && !(await shouldRefreshSession())) {
    return session.token;
  }

  // Si varias peticiones piden renovar a la vez, comparten la misma llamada.
  if (!refreshPromise) {
    refreshPromise = requestRefresh(session.token).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/** Devuelve un token válido (renovándolo si hace falta) y registra actividad, o `null`. */
export async function getValidAccessToken() {
  const token = await refreshAuthSessionIfNeeded(false);
  if (token) {
    await markAuthActivity();
  }
  return token;
}
