/**
 * Atajos de teclado del editor: los de MuseScore 4 por defecto (manual oficial,
 * handbook.musescore.org), para que quien ya usa MuseScore no tenga que
 * aprender otros. Solo se traduce la tecla a una acción; qué hace cada acción
 * depende del modo (normal o escritura) y lo decide el editor.
 *
 * Diferencias con MuseScore:
 * - "Unir compases" no tiene atajo (en MuseScore tampoco lo tiene por defecto).
 * - Ctrl+Y también rehace (costumbre de otros programas).
 * - No hay selección de rangos (Mayús+←→) ni tresillos (Ctrl+2–9) por ahora.
 */

/** Figura de cada tecla numérica (1 = semifusa … 7 = redonda), como en MuseScore. */
export const DURATION_KEYS = {
  1: "64th",
  2: "32nd",
  3: "16th",
  4: "eighth",
  5: "quarter",
  6: "half",
  7: "whole",
};

/** Alteración de cada tecla: - bemol, = becuadro, + sostenido. */
const ACCIDENTAL_KEYS = { "-": -1, "=": 0, "+": 1 };

/**
 * Acción de una pulsación (`KeyboardEvent` o un objeto con `key`, `code`,
 * `ctrlKey`, `metaKey`, `shiftKey` y `altKey`): `[acción, argumento]` o null si
 * la tecla no es del editor.
 *
 * Acciones: undo, redo, toggleInput (N), toggleInsert (Ctrl+I), escape,
 * pitch (±1 semitono), octave (±1), diatonic (±1 grado), chordNote (±1, nota
 * del acorde de arriba/abajo), move (±1), measure (±1), delete, deleteWithTime,
 * note ("A"–"G"), addToChord ("A"–"G"), interval (2–9), duration (figura),
 * rest, dot, accidental (-1/0/1), tie, respell, longer, shorter.
 */
export function keyAction(event) {
  const { key, code = "", shiftKey, altKey } = event;
  const mod = event.ctrlKey || event.metaKey;
  const lower = key.length === 1 ? key.toLowerCase() : key;
  const vertical = { ArrowUp: 1, ArrowDown: -1 }[key];
  const horizontal = { ArrowRight: 1, ArrowLeft: -1 }[key];

  if (mod && lower === "z") return [shiftKey ? "redo" : "undo"];
  if (mod && lower === "y") return ["redo"];
  if (mod && lower === "i") return ["toggleInsert"];
  if (vertical) {
    if (altKey && shiftKey) return ["diatonic", vertical];
    if (altKey) return ["chordNote", vertical];
    return [mod ? "octave" : "pitch", vertical];
  }
  if (horizontal) return [mod ? "measure" : "move", horizontal];
  if (key === "Delete" || key === "Backspace") return [mod ? "deleteWithTime" : "delete"];
  if (key === "Escape") return ["escape"];
  if (mod) return null; // el resto de Ctrl+… es del navegador (copiar, recargar…)

  // Alt+2–9: intervalo por encima. Se mira `code` porque con Alt la tecla puede dar otro carácter.
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
  if (altKey) return digit >= 2 ? ["interval", Number(digit)] : null;

  if (/^[a-g]$/.test(lower)) return [shiftKey ? "addToChord" : "note", lower.toUpperCase()];
  if (lower === "n") return ["toggleInput"];
  if (lower === "t") return ["tie"];
  if (lower === "j") return ["respell"];
  if (shiftKey && lower === "w") return ["longer"];
  if (shiftKey && lower === "q") return ["shorter"];
  if (key === "0") return ["rest"];
  if (DURATION_KEYS[key]) return ["duration", DURATION_KEYS[key]];
  if (key === ".") return ["dot"];
  if (key in ACCIDENTAL_KEYS) return ["accidental", ACCIDENTAL_KEYS[key]];
  return null;
}

/** Figura el doble de larga (`1`) o la mitad (`-1`) que `type`, o null si no hay. */
export function neighbourDuration(type, direction) {
  const order = ["64th", "32nd", "16th", "eighth", "quarter", "half", "whole"];
  const index = order.indexOf(type);
  return index < 0 ? null : order[index + direction] || null;
}

/**
 * Atajos principales tal y como se enseñan al usuario (pantalla de Cuenta).
 * `example` es una pulsación que los produce y `action` lo que hace `keyAction`
 * con ella; la prueba de editorKeys comprueba que coinciden, para que la ayuda
 * no se quede desfasada si cambia un atajo.
 */
export const EDITOR_SHORTCUTS = [
  { keys: ["N"], label: "Modo escritura", example: { key: "n" }, action: "toggleInput" },
  { keys: ["A", "–", "G"], label: "Escribir una nota", example: { key: "c" }, action: "note" },
  { keys: ["1", "–", "7"], label: "Figura", example: { key: "5" }, action: "duration" },
  { keys: ["0"], label: "Silencio", example: { key: "0" }, action: "rest" },
  { keys: ["."], label: "Puntillo", example: { key: "." }, action: "dot" },
  { keys: ["T"], label: "Ligadura", example: { key: "t" }, action: "tie" },
  {
    keys: ["−", "=", "+"],
    label: "Bemol · becuadro · sostenido",
    example: { key: "+" },
    action: "accidental",
  },
  {
    keys: ["↑", "↓"],
    label: "Subir o bajar un semitono",
    example: { key: "ArrowUp" },
    action: "pitch",
  },
  {
    keys: ["Ctrl", "↑"],
    label: "Subir una octava",
    example: { key: "ArrowUp", ctrlKey: true },
    action: "octave",
  },
  {
    keys: ["Supr"],
    label: "La nota pasa a silencio",
    example: { key: "Delete" },
    action: "delete",
  },
  { keys: ["J"], label: "Enarmonía", example: { key: "j" }, action: "respell" },
  { keys: ["Ctrl", "Z"], label: "Deshacer", example: { key: "z", ctrlKey: true }, action: "undo" },
];
