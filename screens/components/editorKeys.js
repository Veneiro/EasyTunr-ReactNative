/**
 * Atajos de teclado del editor: los de MuseScore 4 por defecto (manual oficial,
 * handbook.musescore.org), para que quien ya usa MuseScore no tenga que
 * aprender otros. Solo se traduce la tecla a una acción; qué hace cada acción
 * depende del modo (normal o escritura) y lo decide el editor.
 *
 * Diferencias con MuseScore:
 * - "Unir compases" no tiene atajo (en MuseScore tampoco lo tiene por defecto).
 * - Ctrl+Y también rehace (costumbre de otros programas).
 * - F8 / Mayús+F8 van al aviso siguiente o anterior (como «siguiente problema»
 *   en los editores de código); MuseScore no tiene avisos de OMR.
 * - Las marcas usan los atajos de MuseScore: S ligadura de expresión, Mayús+S
 *   staccato, Mayús+V acento, Mayús+N tenuto, Mayús+O marcato, < y >
 *   reguladores, Insert inserta un compás antes, Ctrl+Supr con un compás
 *   seleccionado lo borra y F9 abre las paletas.
 * - Ctrl+S guarda una versión nueva y Ctrl+= / Ctrl+- / Ctrl+0 cambian el zoom
 *   (en MuseScore, Ctrl++ y Ctrl+-).
 * - Ctrl+2–9 convierte la nota en un grupo irregular (Ctrl+3 tresillo), como en
 *   MuseScore; en Chrome algunos de esos atajos son del navegador (cambiar de
 *   pestaña), así que también están en las paletas.
 * - Ctrl+C / Ctrl+V copian y pegan el compás seleccionado (no hay selección de
 *   rangos con Mayús+←→) y R lo repite en el siguiente.
 * - / añade una acciaccatura delante de la nota.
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

/** Articulación de cada tecla con Mayús, como en MuseScore. */
const SHIFT_ARTICULATIONS = { s: "staccato", v: "accent", n: "tenuto", o: "strong-accent" };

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
 * rest, dot, accidental (-1/0/1), tie, respell, longer, shorter, save,
 * zoom (1 más, -1 menos, 0 al 100 %), issue (±1, aviso siguiente/anterior),
 * slur, articulation (staccato, accent…), hairpin (crescendo/diminuendo),
 * insertMeasure, palettes, tuplet (2–9), copy, paste, repeat, grace.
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
  if (mod && lower === "s") return ["save"];
  if (mod && (key === "+" || key === "=" || code === "NumpadAdd")) return ["zoom", 1];
  if (mod && (key === "-" || code === "NumpadSubtract")) return ["zoom", -1];
  if (mod && (key === "0" || code === "Digit0" || code === "Numpad0")) return ["zoom", 0];
  // Ctrl+2–9: grupo irregular. Se mira `code` (con Mayús la tecla da otro carácter).
  const ctrlDigit = mod && !altKey && /^(?:Digit|Numpad)([2-9])$/.exec(code)?.[1];
  if (ctrlDigit) return ["tuplet", Number(ctrlDigit)];
  if (mod && !shiftKey && lower === "c") return ["copy"];
  if (mod && !shiftKey && lower === "v") return ["paste"];
  if (key === "F8") return ["issue", shiftKey ? -1 : 1];
  if (key === "F9") return ["palettes"];
  if (key === "Insert") return ["insertMeasure"];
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
  if (shiftKey && SHIFT_ARTICULATIONS[lower]) return ["articulation", SHIFT_ARTICULATIONS[lower]];
  if (lower === "s") return ["slur"];
  if (key === "<") return ["hairpin", "crescendo"];
  if (key === ">") return ["hairpin", "diminuendo"];
  if (lower === "n") return ["toggleInput"];
  if (lower === "r" && !shiftKey) return ["repeat"];
  if (key === "/") return ["grace"];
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
    keys: ["Ctrl", "3"],
    label: "Tresillo (Ctrl+2–9: otros grupos)",
    example: { key: "3", code: "Digit3", ctrlKey: true },
    action: "tuplet",
  },
  {
    keys: ["Ctrl", "C"],
    label: "Copiar el compás",
    example: { key: "c", ctrlKey: true },
    action: "copy",
  },
  {
    keys: ["Ctrl", "V"],
    label: "Pegar en el compás",
    example: { key: "v", ctrlKey: true },
    action: "paste",
  },
  { keys: ["R"], label: "Repetir el compás", example: { key: "r" }, action: "repeat" },
  { keys: ["/"], label: "Acciaccatura", example: { key: "/" }, action: "grace" },
  {
    keys: ["Supr"],
    label: "La nota pasa a silencio",
    example: { key: "Delete" },
    action: "delete",
  },
  { keys: ["J"], label: "Enarmonía", example: { key: "j" }, action: "respell" },
  { keys: ["Ctrl", "Z"], label: "Deshacer", example: { key: "z", ctrlKey: true }, action: "undo" },
  { keys: ["F8"], label: "Ir al siguiente aviso", example: { key: "F8" }, action: "issue" },
  {
    keys: ["F9"],
    label: "Paletas (dinámicas, barras…)",
    example: { key: "F9" },
    action: "palettes",
  },
  { keys: ["S"], label: "Ligadura de expresión", example: { key: "s" }, action: "slur" },
  {
    keys: ["Mayús", "S"],
    label: "Staccato",
    example: { key: "S", shiftKey: true },
    action: "articulation",
  },
  { keys: ["<", ">"], label: "Regulador", example: { key: "<" }, action: "hairpin" },
  { keys: ["Ctrl", "S"], label: "Guardar", example: { key: "s", ctrlKey: true }, action: "save" },
  {
    keys: ["Ctrl", "+", "−"],
    label: "Acercar o alejar",
    example: { key: "+", ctrlKey: true },
    action: "zoom",
  },
];
