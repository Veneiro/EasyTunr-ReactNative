/**
 * Datos de una partitura de la biblioteca listos para mostrar: nombre, estado,
 * páginas, fecha relativa y miniatura. Sin interfaz, para poder probarlo.
 *
 * Una partitura es la que devuelve `GET /sheets` (ver server/services/users.py).
 */

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Nombre que se muestra (el que puso el usuario, el del archivo o uno genérico). */
export const sheetName = (sheet) => sheet.name || sheet.filename || "Partitura sin nombre";

/** Número de versiones corregidas guardadas desde el editor. */
export const versionCount = (sheet) => sheet.versions?.length || 0;

/** Páginas de la partitura (0 si viene de un audio). */
export function pageCount(sheet) {
  if (sheet.type === "audio") return 0;
  return sheet.pages?.length || 1;
}

/** Avisos sin resolver de la versión guardada, según la última revisión en el editor. */
export const pendingWarnings = (sheet) => sheet.review?.warnings ?? null;

/**
 * Estado para la etiqueta de la biblioteca: `{ key, tone, label }`. Los avisos
 * los calcula el editor, así que se usa lo que apuntó la última vez que se abrió
 * o se guardó (`sheet.review`, ver server/services/scores.py).
 * - "pending" («Sin revisar»): no se ha abierto nunca en el editor.
 * - "reviewing" («En corrección»): se ha abierto, pero quedan avisos sin resolver
 *   ni descartar. También las corregidas antes de que existiera la revisión
 *   (tienen versiones pero no se sabe cuántos avisos quedan).
 * - "corrected" («Corregida»): se ha abierto y no queda ningún aviso.
 * - "missing": no hay MusicXML (conversión antigua o incompleta).
 */
export function sheetStatus(sheet) {
  if (!sheet.musicxml) return { key: "missing", tone: "error", label: "Sin partitura" };
  const warnings = pendingWarnings(sheet);
  if (!sheet.review?.opened_at) {
    return versionCount(sheet) > 0
      ? { key: "reviewing", tone: "progress", label: "En corrección" }
      : { key: "pending", tone: "warn", label: "Sin revisar" };
  }
  if (warnings > 0) {
    const label = `En corrección · ${warnings} ${warnings === 1 ? "aviso" : "avisos"}`;
    return { key: "reviewing", tone: "progress", label };
  }
  return { key: "corrected", tone: "ok", label: "Corregida" };
}

/** Marca de tiempo (ms) de cuándo se creó, o `NaN` si no se sabe (datos antiguos). */
export function sheetTimestamp(sheet) {
  const value = sheet.created_at;
  if (typeof value === "number") return value;
  return value ? Date.parse(value) : NaN;
}

/**
 * Fecha relativa en español: «ahora», «hace 5 min», «hace 3 h», «ayer»,
 * «hace 4 días» y, a partir de una semana, «7 dic» (con el año si no es el actual).
 * Devuelve "" si la fecha no es válida.
 */
export function relativeDate(value, now = Date.now()) {
  const time = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(time)) return "";
  const minutes = Math.floor((now - time) / 60000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;

  const startOfDay = (ms) => {
    const day = new Date(ms);
    day.setHours(0, 0, 0, 0);
    return day.getTime();
  };
  const days = Math.round((startOfDay(now) - startOfDay(time)) / 86400000);
  if (days <= 1) return "ayer";
  if (days < 7) return `hace ${days} días`;
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${sameYear ? "" : ` ${date.getFullYear()}`}`;
}

/** Línea de detalles: «2 págs. · versión 3 · hace 5 min» (o «Audio · …»). */
export function sheetMeta(sheet, now = Date.now()) {
  const pages = pageCount(sheet);
  const versions = versionCount(sheet);
  return [
    sheet.type === "audio" ? "Audio" : `${pages} ${pages === 1 ? "pág." : "págs."}`,
    versions > 0 ? `versión ${versions + 1}` : null,
    relativeDate(sheet.created_at, now),
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Ruta de la API de la imagen para la miniatura (la primera página), o null si no
 * hay imagen (audio, o PDF antiguo sin páginas guardadas).
 */
export function thumbnailPath(sheet) {
  if (sheet.type === "audio") return null;
  if (sheet.pages?.length) return `/uploads/conversions/${sheet.pages[0]}`;
  if (sheet.page) return `/uploads/conversions/${sheet.page}`;
  const filename = sheet.filename || "";
  if (!filename || filename.toLowerCase().endsWith(".pdf")) return null;
  return `/uploads/sheets/${filename}`;
}

/** Texto en minúsculas y sin tildes, para buscar sin que importen. */
const normalize = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Filtros de la biblioteca que corresponden a un estado de `sheetStatus`. */
const STATUS_FILTERS = ["pending", "reviewing", "corrected"];

/**
 * Filtra la biblioteca por texto (en el nombre, sin importar tildes ni mayúsculas)
 * y por estado: "all", "pending", "reviewing", "corrected" o "audio".
 */
export function filterSheets(sheets, { query = "", filter = "all" } = {}) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return sheets.filter((sheet) => {
    if (filter === "audio" && sheet.type !== "audio") return false;
    if (STATUS_FILTERS.includes(filter) && sheetStatus(sheet).key !== filter) {
      return false;
    }
    const name = normalize(sheetName(sheet));
    return words.every((word) => name.includes(word));
  });
}

/** Recuento por estado: `{ total, pending, reviewing, corrected, audio }`. */
export function countSheets(sheets) {
  return sheets.reduce(
    (counts, sheet) => {
      const { key } = sheetStatus(sheet);
      counts.total += 1;
      if (key in counts) counts[key] += 1;
      if (sheet.type === "audio") counts.audio += 1;
      return counts;
    },
    { total: 0, pending: 0, reviewing: 0, corrected: 0, audio: 0 }
  );
}

/** Las `limit` partituras más recientes (las de fecha desconocida, al final). */
export function recentSheets(sheets, limit = 3) {
  const time = (sheet) => sheetTimestamp(sheet) || 0;
  return [...sheets].sort((a, b) => time(b) - time(a)).slice(0, limit);
}
