/**
 * Cliente de las conversiones asíncronas del backend.
 *
 * El servidor responde a la subida con un `task_id` (HTTP 202) y la conversión
 * sigue en segundo plano; aquí se consulta su estado hasta que termina.
 */
import { authFetch, authFetchOk } from "./http";

const POLL_INTERVAL_MS = 3000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sube `formData` a `endpoint` y devuelve el `task_id` de la conversión. */
export async function startConversion(endpoint, formData) {
  const response = await authFetchOk(
    endpoint,
    { method: "POST", body: formData },
    "No se pudo subir el archivo."
  );
  const { task_id: taskId } = await response.json();
  return taskId;
}

/**
 * Espera a que termine la conversión `taskId`.
 *
 * - `onProgress(message, task)` recibe los mensajes de estado del servidor y la tarea
 *   (con `progress: { done, total }` en las partituras de varias páginas).
 * - `isCancelled()` permite abandonar la espera (p. ej. si se desmonta la pantalla).
 *
 * Devuelve la tarea completada, `null` si se canceló, o lanza un `Error` si falló.
 */
export async function waitForConversion(taskId, { onProgress, isCancelled = () => false } = {}) {
  while (!isCancelled()) {
    await wait(POLL_INTERVAL_MS);
    const response = await authFetch(`/conversion_status/${taskId}`);
    if (response.status === 404) {
      throw new Error(
        "El servidor perdió la tarea de conversión (¿se reinició?). Vuelve a intentarlo."
      );
    }

    const task = await response.json();
    if (task.status === "completed") {
      return task;
    }
    if (task.status === "failed") {
      throw new Error(task.message || "La conversión falló.");
    }
    if (task.message && !isCancelled()) {
      onProgress?.(task.message, task);
    }
  }
  return null;
}
