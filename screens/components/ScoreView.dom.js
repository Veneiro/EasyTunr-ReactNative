"use dom";

/**
 * Visor/editor de partituras con Verovio (componente web compartido).
 *
 * En web se ejecuta como un componente React normal; en Android/iOS, Expo lo
 * monta dentro de un WebView (DOM component). La fuente de verdad es el DOM del
 * MusicXML: Verovio solo dibuja, y cada edición modifica el XML y vuelve a dibujar.
 *
 * Funciona como MuseScore (mismos atajos, ver editorKeys.js): en modo normal se
 * selecciona una nota o un compás y se corrige; con N se pasa al modo escritura,
 * con un cursor en el que se escriben notas (A–G) y silencios (0) con la figura
 * elegida (1–7), sobrescribiendo lo que haya (ver scoreInput.js). Como en
 * MuseScore 4, la barra de escritura va arriba y la barra de estado (selección y
 * zoom) abajo.
 *
 * Encima de eso está la revisión propia de un OMR: los avisos de cada compás
 * (dudas del motor, duración y relleno, ver scoreConfidence.js) se recorren con
 * ◀ ▶ (F8), se ven todos en el panel «Avisos» y cada uno se arregla con una
 * acción rápida (unir compás, escribir notas) o se ignora si no es un error. Al
 * guardar se manda cuántos quedan y cuáles se han ignorado: la biblioteca lo usa
 * para el estado («En corrección» o «Corregida»).
 *
 * Props:
 * - musicxml: texto MusicXML a mostrar.
 * - onEvent: acción nativa (asíncrona) que recibe métricas, la nota seleccionada y
 *   el compás seleccionado (`{ type: "measure", number }`, para la imagen original),
 *   si hay cambios sin guardar (`{ type: "dirty", dirty }`) y la respuesta a una
 *   petición de exportar (`{ type: "export", saved, warnings }`).
 * - onSave: acción nativa (asíncrona) que recibe `{ musicxml, review }` (review:
 *   `{ warnings, dismissed }`) y devuelve `{ ok, message }`. Sin ella no se muestra
 *   el botón de guardar.
 * - confidence: confianza por compás del motor OMR (opcional, ver scoreConfidence.js):
 *   los compases dudosos se sombrean y se explican al tocarlos.
 * - original: salida original del OMR, si `musicxml` es una versión corregida. Los
 *   compases que ya no son como los leyó el OMR cuentan como corregidos y no avisan
 *   de las dudas del motor (también tras guardar y volver a abrir). Sin ella, la
 *   referencia es el propio `musicxml`.
 * - review: última revisión guardada (`{ dismissed: [...] }`), para no volver a
 *   avisar de lo que el usuario ya ignoró.
 * - exportRequest: contador; cada vez que cambia, el editor guarda los cambios
 *   pendientes y responde con el evento "export" (la pantalla abre el menú).
 * - preload: solo carga Verovio, sin dibujar nada (para precargar el editor).
 *
 * Eventos de carga (por onEvent): "loading" (empieza a cargar Verovio), "ready"
 * (partitura dibujada, con los avisos de la versión abierta en `review`) y
 * "error". El indicador de carga lo pinta la pantalla.
 * - dom: opciones del WebView en nativo (las gestiona Expo).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import createVerovioModule from "verovio/wasm";
import { VerovioToolkit } from "verovio/esm";

import EditorPalettes from "./EditorPalettes";
import { EditHistory, editElement, toggleInSet } from "./editHistory";
import {
  AlertIcon,
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  NoteIcon,
  PaletteIcon,
  PencilIcon,
  RestIcon,
  TieIcon,
  UndoIcon,
} from "./editorIcons";
import { keyAction, neighbourDuration } from "./editorKeys";
import { combineDoubts, ISSUE_LABELS, measureDoubts, measureIssues } from "./scoreConfidence";
import {
  barlineStyle,
  clefAt,
  deleteMeasure,
  fullSignatures,
  insertMeasure,
  measureMarkAction,
  measureMarks,
  noteMarks,
  removeNoteMark,
  setBarline,
  setClef,
  setDynamic,
  setHairpin,
  setKey,
  setTempo,
  setTimeSignature,
  toggleArpeggio,
  toggleArticulation,
  toggleEnding,
  toggleFermata,
  toggleJump,
  toggleOrnament,
  toggleRepeat,
  toggleSlur,
  toggleText,
} from "./scoreMarks";
import { beamState, breakBeam, joinBeam, removeBeam, resetBeams } from "./scoreBeams";
import { copyMeasure, pasteMeasure, repeatMeasure } from "./scoreClipboard";
import {
  groupAsTuplet,
  makeTuplet,
  mergeTuplet,
  removeTupletWithTime,
  TUPLETS,
  tupletIsRests,
} from "./scoreTuplets";
import {
  addChordNote,
  addGraceNote,
  addInterval,
  normalizePadding,
  trimPadding,
  cursorAt,
  cursorAtMeasure,
  measureCursor,
  planWrite,
  resolveCursor,
  stepCursor,
  writeAtCursor,
} from "./scoreInput";
import {
  addTie,
  adjacentNote,
  chordNeighbour,
  deleteNote,
  describeNote,
  drawnNotesByVoice,
  durationNeedsRescale,
  findInferredTime,
  findNote,
  fifthsAt,
  firstTime,
  hasTieStart,
  isHiddenRest,
  keyAlterOf,
  measureLengthChecks,
  measuresOf,
  mergeMeasureWithNext,
  parseScore,
  removeWithTime,
  renderableScore,
  respellNote,
  scoreMeasures,
  serializeScore,
  setAlter,
  setDuration,
  setTime,
  stepDiatonic,
  tieTarget,
  timeAt,
  toggleTie,
  transposeNote,
} from "./scoreModel";

/** Escala de Verovio al 100 % de zoom. */
const SCALE = 40;
/** Niveles de zoom (Ctrl+= / Ctrl+-, botones de la barra de estado). */
const ZOOM_LEVELS = [50, 67, 80, 100, 125, 150, 200];
const ZOOM_STORAGE_KEY = "easytunr.editor.zoom";
/** A partir de este ancho el panel de avisos va al lado de la partitura; por debajo, encima. */
const SIDE_PANEL_MIN_WIDTH = 760;
const TAP_RADIUS_PX = 24;
const DOUBT_COLORS = {
  length: "rgba(230, 57, 70, 0.22)",
  bar: "rgba(255, 140, 0, 0.28)",
  symbols: "rgba(255, 210, 0, 0.25)",
};
// Indicaciones de compás más habituales, para corregir la que deduce el motor.
const COMMON_TIMES = ["2/4", "3/4", "4/4", "2/2", "3/8", "6/8"];
// Figuras de la barra, de la más corta a la más larga (teclas 1–7, como en MuseScore).
const DURATION_BUTTONS = [
  ["64th", "Semifusa (1)"],
  ["32nd", "Fusa (2)"],
  ["16th", "Semicorchea (3)"],
  ["eighth", "Corchea (4)"],
  ["quarter", "Negra (5)"],
  ["half", "Blanca (6)"],
  ["whole", "Redonda (7)"],
];
const DURATION_NAMES = {
  "64th": "semifusa",
  "32nd": "fusa",
  "16th": "semicorchea",
  eighth: "corchea",
  quarter: "negra",
  half: "blanca",
  whole: "redonda",
};
const ACCIDENTAL_BUTTONS = [
  [-1, "♭", "Bemol (-)"],
  [0, "♮", "Becuadro (=)"],
  [1, "♯", "Sostenido (+)"],
];
// Botones de nota del modo escritura (en el móvil no hay teclado).
const NOTE_BUTTONS = [
  ["C", "Do"],
  ["D", "Re"],
  ["E", "Mi"],
  ["F", "Fa"],
  ["G", "Sol"],
  ["A", "La"],
  ["B", "Si"],
];
const CURSOR_COLOR = "rgba(30, 100, 255, 0.28)";

let toolkitPromise = null;

/** Carga el módulo WASM una sola vez por WebView/página. */
function getToolkit() {
  if (!toolkitPromise) {
    toolkitPromise = createVerovioModule().then((module) => new VerovioToolkit(module));
  }
  return toolkitPromise;
}

/** Zoom guardado en este navegador/WebView (100 si no hay o no es válido). */
function storedZoom() {
  try {
    const value = Number(window.localStorage?.getItem(ZOOM_STORAGE_KEY));
    return ZOOM_LEVELS.includes(value) ? value : 100;
  } catch {
    return 100;
  }
}

/** Si el dispositivo se maneja con el dedo (para no enseñar atajos de teclado). */
const isTouchDevice = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;

/** Crea un rectángulo SVG con la clase `className` y el relleno `fill`. */
function svgRect(className, { x, y, width, height }, fill) {
  const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  rect.setAttribute("class", className);
  rect.setAttribute("x", x);
  rect.setAttribute("y", y);
  rect.setAttribute("width", width);
  rect.setAttribute("height", height);
  rect.setAttribute("fill", fill);
  return rect;
}

/** <g class="measure"> del compás `number` (los marca markDoubtfulMeasures). */
const measureElement = (container, number) =>
  number == null ? null : container.querySelector(`g.measure[data-number="${number}"]`);

/**
 * Sombrea los compases dudosos (rectángulo detrás del compás) y anota en cada
 * <g class="measure"> su número de MusicXML (data-number) para buscarlo al tocar.
 */
function markDoubtfulMeasures(container, xmlDoc, doubts) {
  const measures = scoreMeasures(xmlDoc);
  container.querySelectorAll("g.measure").forEach((measureEl, index) => {
    const number = measures[index]?.getAttribute("number");
    if (number == null) return;
    measureEl.dataset.number = number;
    measureEl.dataset.index = index;
    const doubt = doubts.get(number);
    if (!doubt) return;
    const rect = svgRect("doubt", measureEl.getBBox(), DOUBT_COLORS[doubt.level]);
    measureEl.insertBefore(rect, measureEl.firstChild);
  });
}

/**
 * Recuadra el compás seleccionado, como la selección de compás de MuseScore
 * (solo cuando no hay una nota seleccionada).
 */
function drawMeasureSelection(container, number) {
  container.querySelectorAll(".measure-sel").forEach((el) => el.remove());
  const measureEl = measureElement(container, number);
  if (!measureEl) return null;
  const box = measureEl.getBBox();
  const pad = 100; // unidades de Verovio (unos 4 px al 100 %)
  const rect = svgRect(
    "measure-sel",
    { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad },
    MEASURE_SELECTION_FILL
  );
  rect.setAttribute("stroke", SELECTION_COLOR);
  rect.setAttribute("stroke-width", 2);
  rect.setAttribute("vector-effect", "non-scaling-stroke");
  rect.setAttribute("rx", 80);
  measureEl.appendChild(rect);
  return rect;
}

/**
 * Verovio no conserva los ids del MusicXML: se emparejan las notas dibujadas con
 * las <note> por compás, capa (voz) y orden, y se marca cada grupo con data-en.
 * Los silencios invisibles se dibujan (en gris, ver renderableScore) y cuentan
 * como cualquier silencio.
 */
function tagRenderedNotes(container, xmlDoc) {
  const xmlMeasures = scoreMeasures(xmlDoc);
  let mapped = 0;
  container.querySelectorAll("g.measure").forEach((measureEl, index) => {
    if (!xmlMeasures[index]) return;
    const voices = drawnNotesByVoice(xmlMeasures[index]);
    measureEl.querySelectorAll("g.layer").forEach((layer, layerIndex) => {
      layer.querySelectorAll("g.note, g.rest, g.mRest").forEach((el, i) => {
        const note = voices[layerIndex]?.[i];
        if (note) {
          el.dataset.en = note.getAttribute("id");
          // Relleno invisible del OMR: se ve en gris para poder borrarlo.
          if (isHiddenRest(note)) el.classList.add("pad");
          mapped++;
        }
      });
    });
  });
  return mapped;
}

/**
 * Dibuja el cursor del modo escritura: un rectángulo azul sobre la nota del
 * cursor o, si ahí no hay nada dibujado (relleno invisible, final del compás),
 * junto a la nota dibujada más cercana de la misma voz.
 */
function drawInputCursor(container, xmlDoc, cursor) {
  container.querySelectorAll(".input-cursor").forEach((el) => el.remove());
  const resolved = cursor && resolveCursor(xmlDoc, cursor);
  const measureEl = resolved && container.querySelectorAll("g.measure")[cursor.measure];
  if (!measureEl) return null;
  const drawn = (event) =>
    event?.el.tagName === "note"
      ? measureEl.querySelector(`[data-en="${event.el.getAttribute("id")}"]`)
      : null;
  const { events, index } = resolved;
  const own = drawn(events[index]);
  const before = events.slice(0, index).reverse().map(drawn).find(Boolean);
  const after = events
    .slice(index + 1)
    .map(drawn)
    .find(Boolean);
  const reference = own || before || after;
  const staff = reference?.closest("g.staff") || measureEl.querySelector("g.staff");
  if (!staff) return null;
  const staffBox = staff.getBBox();
  const width = Math.max(staffBox.height * 0.3, 60);
  let x;
  if (own) {
    const box = own.getBBox();
    x = box.x - width * 0.15;
  } else if (before) {
    const box = before.getBBox();
    x = box.x + box.width + width * 0.3;
  } else if (after) {
    x = after.getBBox().x - width * 1.3;
  } else {
    x = measureEl.getBBox().x + width;
  }
  const rect = svgRect(
    "input-cursor",
    {
      x,
      y: staffBox.y - width * 0.3,
      width: own ? own.getBBox().width + width * 0.3 : width,
      height: staffBox.height + width * 0.6,
    },
    CURSOR_COLOR
  );
  measureEl.appendChild(rect);
  return rect;
}

/** Nota bajo el dedo o, si no hay ninguna, la más cercana dentro de TAP_RADIUS_PX. */
function findTappedNote(container, event) {
  const direct = event.target.closest?.("[data-en]");
  if (direct) return direct;
  let best = null;
  let bestDistance = TAP_RADIUS_PX;
  container.querySelectorAll("[data-en]").forEach((el) => {
    const r = el.getBoundingClientRect();
    const dx = Math.max(r.left - event.clientX, 0, event.clientX - r.right);
    const dy = Math.max(r.top - event.clientY, 0, event.clientY - r.bottom);
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance) {
      best = el;
      bestDistance = distance;
    }
  });
  return best;
}

/** Compás `number` de la parte de la nota `noteId` (o de la primera parte), o null. */
function measureInPart(xmlDoc, noteId, number) {
  if (!xmlDoc || number == null) return null;
  const part = findNote(xmlDoc, noteId)?.closest("part") || xmlDoc.querySelector("part");
  return measuresOf(part).find((m) => m.getAttribute("number") === number) || null;
}

/** Lo seleccionado, para las paletas: marcas de la nota y del compás y lo que vale en él. */
function selectionTarget(xmlDoc, noteId, number) {
  const note = xmlDoc ? findNote(xmlDoc, noteId) : null;
  const measure = measureInPart(xmlDoc, noteId, number);
  const time = measure && timeAt(measure);
  const staff = note?.querySelector(":scope > staff")?.textContent || "1";
  return {
    note: note ? noteId : null,
    measure: measure ? number : null,
    noteMarks: note ? noteMarks(note) : [],
    measureMarks: measure ? measureMarks(measure) : [],
    fifths: measure ? fifthsAt(measure) : null,
    clef: measure ? clefAt(measure, staff) : null,
    time: time ? `${time.beats}/${time.beatType}` : null,
    barline: measure ? barlineStyle(measure) : null,
    beam: note ? beamState(note) : null,
    tuplet: !!note?.querySelector(":scope > time-modification"),
    rest: !!note && !note.querySelector(":scope > pitch"),
  };
}

const EMPTY_TARGET = selectionTarget(null, null, null);

/** Números de los compases que tienen (en alguna parte) silencios invisibles del OMR. */
const paddedMeasures = (xmlDoc) =>
  new Set(
    [...xmlDoc.querySelectorAll("measure > note")]
      .filter(isHiddenRest)
      .map((note) => note.parentNode.getAttribute("number"))
  );

/** Estado de React con una ref al valor actual (para leerlo desde el manejador de teclado). */
function useRefState(initial) {
  const [value, setValue] = useState(initial);
  const ref = useRef(value);
  const set = useCallback((next) => {
    ref.current = next;
    setValue(next);
  }, []);
  return [value, set, ref];
}

/** "1 aviso" / "3 avisos". */
const countText = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;

export default function ScoreView({
  musicxml,
  original,
  onEvent,
  onSave,
  confidence,
  review,
  exportRequest,
  preload,
}) {
  const rootRef = useRef(null);
  const containerRef = useRef(null);
  const xmlDocRef = useRef(null);
  const toolkitRef = useRef(null);
  const selectedRef = useRef(null);
  // Deshacer/rehacer (patrón Command, ver editHistory.js).
  const historyRef = useRef(null);
  const [selection, setSelection] = useState(null);
  const [status, setStatus] = useState("Cargando el editor…");
  // Copia del estado del historial para la barra de herramientas.
  const [historyState, setHistoryState] = useState({
    canUndo: false,
    canRedo: false,
    dirty: false,
  });
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  // Compás deducido por el motor (no impreso) pendiente de confirmar, p. ej. "2/4".
  const [inferredTime, setInferredTime] = useState(null);
  // Figura, puntillos y alteración de la nota seleccionada (para marcar los botones).
  const [selectedInfo, setSelectedInfo] = useState(null);
  const [zoom, setZoom, zoomRef] = useRefState(storedZoom());
  // Ancho del editor, para decidir dónde va el panel de avisos.
  const [rootWidth, setRootWidth] = useState(0);
  // Partitura dibujada (hasta entonces no se enseña el botón de avisos).
  const [ready, setReady] = useState(false);
  const lastRenderWidthRef = useRef(0);

  // Modo escritura (N), modo inserción (Ctrl+I), figura con la que se escribe,
  // alteración pendiente para la próxima nota y cursor (ver scoreInput.js).
  const [inputMode, setInputMode, inputModeRef] = useRefState(false);
  const [insertMode, setInsertMode, insertModeRef] = useRefState(false);
  const [inputDuration, setInputDuration, inputDurationRef] = useRefState({
    type: "quarter",
    dots: 0,
  });
  const [pendingAlter, setPendingAlter, pendingAlterRef] = useRefState(null);
  const cursorRef = useRef(null);

  // En nativo `confidence` llega como un objeto nuevo en cada render (cruza el puente):
  // se compara por contenido para no recalcular ni redibujar sin motivo.
  const confidenceKey = JSON.stringify(confidence ?? null);
  const engineDoubts = useMemo(() => measureDoubts(JSON.parse(confidenceKey)), [confidenceKey]);
  const engineDoubtsRef = useRef(engineDoubts);
  // Avisos ignorados en la última revisión guardada. Se leen al abrir la
  // partitura (no recargan el editor si cambian después).
  const reviewKey = JSON.stringify(review?.dismissed ?? []);
  const savedDismissedRef = useRef([]);
  useEffect(() => {
    savedDismissedRef.current = JSON.parse(reviewKey);
  }, [reviewKey]);
  // Avisos ignorados ahora (cambian con «Ignorar» y se deshacen como una edición).
  const dismissedRef = useRef(new Set());
  // Contenido de cada compás tal como lo leyó el OMR: los que cambien están corregidos.
  const originalSignaturesRef = useRef(new Map());
  // Avisos sin ignorar por compás (para sombrear) y lista de todos los avisos,
  // recalculados en cada dibujo.
  const doubtsRef = useRef(new Map());
  const issuesRef = useRef([]);
  const [issues, setIssues] = useState([]);
  const [padded, setPadded] = useState(() => new Set());
  const activeIssues = useMemo(() => issues.filter((issue) => !issue.dismissed), [issues]);
  // Compás seleccionado (número de MusicXML), para la selección de compás y "unir".
  const selectedMeasureRef = useRef(null);
  const [selectedMeasure, setSelectedMeasure] = useState(null);
  // Aviso que se está mirando (clave "<compás>:<tipo>"), para ◀ ▶ y «Ignorar».
  const [currentIssue, setCurrentIssue, currentIssueRef] = useRefState(null);
  // Panel lateral abierto: "issues" (avisos), "palettes" (paletas) o null, y
  // pestaña de los avisos ("open" o "dismissed").
  const [panel, setPanel, panelRef] = useRefState(null);
  const [panelTab, setPanelTab] = useState("open");
  const panelOpen = panel === "issues";
  // Lo seleccionado, para las paletas, y si se releen las notas al cambiar clave o armadura.
  const [target, setTarget] = useState(EMPTY_TARGET);
  const [reread, setReread, rereadRef] = useRefState(false);
  // Compás copiado (Ctrl+C) para pegarlo con Ctrl+V.
  const [clipboard, setClipboard, clipboardRef] = useRefState(null);

  // En nativo, cada vez que el padre vuelve a renderizar, onEvent llega como una
  // función nueva (cruza el puente). Se guarda en una ref para que no dispare el
  // efecto de carga: si no, se recargaría el MusicXML original en bucle.
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);
  const report = useCallback((data) => {
    onEventRef.current?.(data)?.catch?.(() => {});
  }, []);
  const onSaveRef = useRef(onSave);
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);
  // Avisa de si hay cambios sin guardar (la pantalla lo usa antes de exportar y al salir).
  useEffect(() => {
    report({ type: "dirty", dirty: historyState.dirty });
  }, [historyState.dirty, report]);
  const canSave = typeof onSave === "function";

  /** Estado de la revisión para guardar: avisos que quedan e ignorados que siguen existiendo. */
  const reviewState = useCallback(() => {
    const all = issuesRef.current;
    return {
      warnings: all.filter((issue) => !issue.dismissed).length,
      dismissed: all.filter((issue) => issue.dismissed).map((issue) => issue.key),
    };
  }, []);

  /** Vuelve a pintar el cursor del modo escritura (o lo quita) y lo deja a la vista. */
  const drawCursor = useCallback(
    (scroll = false) => {
      const container = containerRef.current;
      if (!container || !xmlDocRef.current) return;
      const rect = drawInputCursor(
        container,
        xmlDocRef.current,
        inputModeRef.current ? cursorRef.current : null
      );
      if (scroll) rect?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    },
    [inputModeRef]
  );

  /** Recuadra el compás seleccionado si no hay una nota seleccionada (selección de compás). */
  const refreshMeasureSelection = useCallback(() => {
    const container = containerRef.current;
    if (!container) return null;
    setTarget(selectionTarget(xmlDocRef.current, selectedRef.current, selectedMeasureRef.current));
    return drawMeasureSelection(
      container,
      selectedRef.current || inputModeRef.current ? null : selectedMeasureRef.current
    );
  }, [inputModeRef]);

  /** Dibuja el XML actual y vuelve a marcar la selección. Devuelve el tiempo en ms. */
  const render = useCallback(() => {
    const started = performance.now();
    const toolkit = toolkitRef.current;
    const container = containerRef.current;
    const scale = Math.round((SCALE * zoomRef.current) / 100);
    const width = container.clientWidth || 360;
    lastRenderWidthRef.current = width;
    toolkit.setOptions({
      scale,
      pageWidth: Math.floor((width - 8) * (100 / scale)),
      adjustPageHeight: true,
      breaks: "auto",
      svgHtml5: true,
    });
    toolkit.loadData(renderableScore(xmlDocRef.current));
    let svg = "";
    for (let page = 1; page <= toolkit.getPageCount(); page++) svg += toolkit.renderToSVG(page);
    container.innerHTML = svg;
    const mapped = tagRenderedNotes(container, xmlDocRef.current);
    const xmlDoc = xmlDocRef.current;
    const original = originalSignaturesRef.current;
    const edited = new Set(
      [...fullSignatures(xmlDoc)]
        .filter(([number, signature]) => original.get(number) !== signature)
        .map(([number]) => number)
    );
    const numbers = scoreMeasures(xmlDoc).map((measure) => measure.getAttribute("number"));
    const lengths = measureLengthChecks(xmlDoc);
    const dismissed = dismissedRef.current;
    issuesRef.current = measureIssues(numbers, engineDoubtsRef.current, lengths, edited, dismissed);
    doubtsRef.current = combineDoubts(numbers, engineDoubtsRef.current, lengths, edited, dismissed);
    markDoubtfulMeasures(container, xmlDoc, doubtsRef.current);
    if (selectedRef.current) {
      container.querySelector(`[data-en="${selectedRef.current}"]`)?.classList.add("sel");
    }
    refreshMeasureSelection();
    drawCursor();
    return { ms: Math.round(performance.now() - started), mapped };
  }, [drawCursor, refreshMeasureSelection, zoomRef]);

  /** Tras cualquier cambio del documento: redibuja y actualiza la barra, los avisos y el compás. */
  const afterChange = useCallback(() => {
    const result = render();
    const history = historyRef.current;
    setHistoryState({
      canUndo: history.canUndo,
      canRedo: history.canRedo,
      dirty: history.isDirty,
    });
    setInferredTime(findInferredTime(xmlDocRef.current));
    setIssues(issuesRef.current);
    setPadded(paddedMeasures(xmlDocRef.current));
    return result;
  }, [render]);

  // Precarga: deja el WASM de Verovio compilado para cuando se abra una partitura.
  useEffect(() => {
    if (!preload) return;
    const started = performance.now();
    getToolkit()
      .then(() => report({ type: "preloaded", loadMs: Math.round(performance.now() - started) }))
      .catch(() => {});
  }, [preload, report]);

  useEffect(() => {
    if (!musicxml) return;
    let cancelled = false;
    const started = performance.now();
    report({ type: "loading" });
    getToolkit()
      .then((toolkit) => {
        if (cancelled) return;
        const loadMs = Math.round(performance.now() - started);
        toolkitRef.current = toolkit;
        // Los <forward> del OMR pasan a silencios invisibles (se dibujan en gris y se
        // pueden borrar); al original se le hace lo mismo para comparar compases.
        const xmlDoc = parseScore(musicxml);
        normalizePadding(xmlDoc);
        xmlDocRef.current = xmlDoc;
        originalSignaturesRef.current = fullSignatures(xmlDoc);
        if (original) {
          try {
            const originalDoc = parseScore(original);
            normalizePadding(originalDoc);
            originalSignaturesRef.current = fullSignatures(originalDoc);
          } catch {
            // Si el original no se puede leer, la referencia es la versión abierta.
          }
        }
        dismissedRef.current = new Set(savedDismissedRef.current);
        historyRef.current = new EditHistory();
        selectedRef.current = null;
        selectedMeasureRef.current = null;
        cursorRef.current = null;
        setSelectedMeasure(null);
        setCurrentIssue(null);
        setInputMode(false);
        setInsertMode(false);
        setSelection(null);
        setSelectedInfo(null);
        const { ms, mapped } = afterChange();
        setReady(true);
        const notes = xmlDoc.querySelectorAll("note").length;
        setStatus(
          isTouchDevice()
            ? "Toca una nota o un compás para corregirlo."
            : "Haz clic en una nota o un compás · N: escribir notas · F8: siguiente aviso"
        );
        report({
          type: "ready",
          loadMs,
          renderMs: ms,
          notes,
          mapped,
          xmlChars: musicxml.length,
          review: reviewState(),
        });
      })
      .catch((error) => {
        setStatus(`Error: ${error.message}`);
        report({ type: "error", message: String(error.message) });
      });
    return () => {
      cancelled = true;
    };
    // Solo se recarga si cambia el contenido del MusicXML (los strings se comparan por valor).
  }, [
    musicxml,
    original,
    afterChange,
    report,
    reviewState,
    setCurrentIssue,
    setInputMode,
    setInsertMode,
  ]);

  // Si la confianza llega o cambia después del MusicXML, se vuelve a dibujar para sombrear.
  useEffect(() => {
    engineDoubtsRef.current = engineDoubts;
    if (toolkitRef.current && xmlDocRef.current && historyRef.current) afterChange();
  }, [engineDoubts, afterChange]);

  // Al cambiar el ancho (girar el móvil, abrir el panel, redimensionar la ventana)
  // se vuelve a maquetar la partitura para que los sistemas ocupen todo el ancho.
  useEffect(() => {
    const root = rootRef.current;
    const container = containerRef.current;
    if (!root || !container || typeof ResizeObserver === "undefined") return undefined;
    let timer = null;
    const observer = new ResizeObserver(() => {
      setRootWidth(root.clientWidth);
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!toolkitRef.current || !xmlDocRef.current || !historyRef.current) return;
        if (Math.abs(container.clientWidth - lastRenderWidthRef.current) < 4) return;
        render();
      }, 150);
    });
    observer.observe(root);
    observer.observe(container);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [render]);

  /** Nota seleccionada (o null). */
  const selectedNote = useCallback(() => findNote(xmlDocRef.current, selectedRef.current), []);

  /** Describe la nota seleccionada (si sigue existiendo) con un prefijo opcional. */
  const describeSelection = useCallback(
    (prefix) => {
      const note = selectedNote();
      const text = note ? describeNote(note) : null;
      return [prefix, text].filter(Boolean).join(" · ") || null;
    },
    [selectedNote]
  );

  /** Marca en el dibujo la nota seleccionada y avisa de qué figura y alteración tiene. */
  const highlightSelected = useCallback(() => {
    const container = containerRef.current;
    container.querySelectorAll(".sel").forEach((el) => el.classList.remove("sel"));
    const note = selectedNote();
    if (!note) {
      selectedRef.current = null;
      setSelectedInfo(null);
      return;
    }
    container.querySelector(`[data-en="${selectedRef.current}"]`)?.classList.add("sel");
    setSelectedInfo({
      type: note.querySelector("type")?.textContent || null,
      dots: note.querySelectorAll(":scope > dot").length,
      alter: note.querySelector("pitch")
        ? Number(note.querySelector("pitch > alter")?.textContent || 0)
        : null,
    });
  }, [selectedNote]);

  /**
   * Recuerda el compás seleccionado (y lo comunica para la imagen original). Si
   * el compás tiene avisos, el primero pasa a ser el que se está mirando.
   */
  const selectMeasure = useCallback(
    (number, issueKey = null) => {
      const value = number ?? null;
      selectedMeasureRef.current = value;
      setSelectedMeasure(value);
      const own = issuesRef.current.filter((issue) => issue.number === value && !issue.dismissed);
      const current = own.find((issue) => issue.key === (issueKey ?? currentIssueRef.current));
      setCurrentIssue(current?.key ?? own[0]?.key ?? null);
      refreshMeasureSelection();
      if (value != null) report({ type: "measure", number: value });
    },
    [currentIssueRef, refreshMeasureSelection, report, setCurrentIssue]
  );

  /** Selecciona la nota `id` (o nada) y la describe. */
  const select = useCallback(
    (id, prefix) => {
      selectedRef.current = id;
      highlightSelected();
      setSelection(describeSelection(prefix));
      const note = selectedNote();
      if (note) selectMeasure(note.closest("measure")?.getAttribute("number"));
      else refreshMeasureSelection();
    },
    [describeSelection, highlightSelected, refreshMeasureSelection, selectMeasure, selectedNote]
  );

  /** Lleva la vista al compás `number`. */
  const scrollToMeasure = useCallback((number, block = "center") => {
    measureElement(containerRef.current, number)?.scrollIntoView?.({
      block,
      inline: "nearest",
      behavior: "smooth",
    });
  }, []);

  /** Aplica una edición a través del historial (así se puede deshacer). */
  const apply = useCallback(
    (command) => {
      if (!historyRef.current?.execute(command)) return false;
      const { ms } = afterChange();
      report({ type: "edit", label: command.label, renderMs: ms });
      return true;
    },
    [afterChange, report]
  );

  /**
   * Edita la nota seleccionada con `mutate(note)`. El comando guarda el compás
   * (las alteraciones y las barras de unión dependen de las notas vecinas) o la
   * parte entera si `wholePart(note)` (cuando cambian las divisiones o se toca el
   * compás siguiente). Si `mutate` devuelve un id (o null), pasa a ser la nota
   * seleccionada. Devuelve si hubo cambio.
   */
  const editSelected = useCallback(
    (label, mutate, wholePart = () => false) => {
      const note = selectedNote();
      if (!note) {
        setSelection("Selecciona primero una nota o un silencio.");
        return false;
      }
      const target = wholePart(note) ? note.closest("part") : note.closest("measure");
      const command = editElement(target, () => mutate(note), label);
      if (!apply(command)) {
        if (command.result?.reason) setSelection(command.result.reason);
        return false;
      }
      const result = command.result;
      select(typeof result === "string" || result === null ? result : selectedRef.current);
      return true;
    },
    [apply, select, selectedNote]
  );

  // ------------------------------------------------------------ modo escritura

  /** Pone el cursor en `cursor` y selecciona lo que haya ahí (para subirlo o bajarlo con ↑↓). */
  const placeCursor = useCallback(
    (cursor) => {
      if (!cursor) return;
      cursorRef.current = cursor;
      const event = resolveCursor(xmlDocRef.current, cursor)?.event;
      select(event?.el.tagName === "note" ? event.el.getAttribute("id") : null);
      if (!event)
        selectMeasure(scoreMeasures(xmlDocRef.current)[cursor.measure]?.getAttribute("number"));
      drawCursor(true);
    },
    [drawCursor, select, selectMeasure]
  );

  /** Entra en el modo escritura con el cursor en la nota seleccionada (o en el compás). */
  const startInput = useCallback(() => {
    const xmlDoc = xmlDocRef.current;
    if (!xmlDoc) return null;
    const note = selectedNote();
    const measureIndex = scoreMeasures(xmlDoc).findIndex(
      (m) => m.getAttribute("number") === selectedMeasureRef.current
    );
    const cursor = note ? cursorAt(note) : cursorAtMeasure(xmlDoc, 0, Math.max(measureIndex, 0));
    const type = note?.querySelector("type")?.textContent;
    if (type) setInputDuration({ type, dots: note.querySelectorAll(":scope > dot").length });
    setInputMode(true);
    placeCursor(cursor);
    return cursor;
  }, [placeCursor, selectedNote, setInputDuration, setInputMode]);

  const stopInput = useCallback(() => {
    setInputMode(false);
    setInsertMode(false);
    setPendingAlter(null);
    drawCursor();
    refreshMeasureSelection();
  }, [drawCursor, refreshMeasureSelection, setInputMode, setInsertMode, setPendingAlter]);

  const toggleInput = useCallback(() => {
    if (inputModeRef.current) stopInput();
    else startInput();
  }, [inputModeRef, startInput, stopInput]);

  const toggleInsert = useCallback(() => {
    if (!inputModeRef.current) startInput();
    setInsertMode(!insertModeRef.current);
  }, [inputModeRef, insertModeRef, setInsertMode, startInput]);

  /**
   * Escribe en el cursor una nota (`pitch`: `{ step }`, con octava y alteración
   * automáticas, o `{ step, alter, octave }`) o un silencio (`pitch` null), con la
   * figura elegida. Si no se está en modo escritura, entra en él en la selección.
   * Con `tieFrom`, liga la nota escrita con esa (T).
   */
  const writeNote = useCallback(
    (pitch, { tieFrom = null } = {}) => {
      const xmlDoc = xmlDocRef.current;
      if (!xmlDoc) return;
      if (!inputModeRef.current && !startInput()) return;
      const cursor = cursorRef.current;
      const { type, dots } = inputDurationRef.current;
      const insert = insertModeRef.current;
      const plan = planWrite(xmlDoc, cursor, { type, dots, insert });
      if (plan.reason) {
        setSelection(plan.reason);
        return;
      }
      const measure = resolveCursor(xmlDoc, cursor).measure;
      // Si cambian las divisiones o la ligadura viene del compás anterior, se guarda la parte.
      const target = plan.rescale || tieFrom ? measure.parentNode : measure;
      const spec = pitch && { ...pitch, alter: pitch.alter ?? pendingAlterRef.current };
      const command = editElement(
        target,
        () => {
          const result = writeAtCursor(xmlDoc, cursor, { pitch: spec, type, dots, insert });
          const from = tieFrom && findNote(xmlDoc, tieFrom);
          const to = result && findNote(xmlDoc, result.noteId);
          if (from && to) addTie(from, to);
          return result;
        },
        pitch ? "nota" : "silencio"
      );
      if (!apply(command)) return;
      setPendingAlter(null);
      cursorRef.current = command.result.cursor;
      select(command.result.noteId);
      drawCursor(true);
    },
    [
      apply,
      drawCursor,
      inputDurationRef,
      inputModeRef,
      insertModeRef,
      pendingAlterRef,
      select,
      setPendingAlter,
      startInput,
    ]
  );

  // ------------------------------------------------------------ ediciones

  const transpose = useCallback(
    (delta) =>
      editSelected("altura", (note) =>
        note.querySelector("pitch") ? transposeNote(note, delta) : false
      ),
    [editSelected]
  );
  const diatonic = useCallback(
    (delta) => editSelected("altura", (note) => stepDiatonic(note, delta)),
    [editSelected]
  );
  const respell = useCallback(() => editSelected("enarmonía", respellNote), [editSelected]);

  /** Figura: en modo escritura, la de las próximas notas; si no, la de la nota seleccionada. */
  const changeDuration = useCallback(
    (type, dots = 0) => {
      if (!type) return;
      if (inputModeRef.current) {
        setInputDuration({ type, dots });
        return;
      }
      if (selectedNote()?.querySelector(":scope > time-modification")) {
        setSelection(
          "Es una nota de un grupo irregular: su figura es la del grupo. Para cambiarla, quita el grupo en las paletas."
        );
        return;
      }
      editSelected(
        "duración",
        (note) => setDuration(note, type, dots),
        (note) => durationNeedsRescale(note, type, dots)
      );
    },
    [editSelected, inputModeRef, selectedNote, setInputDuration]
  );
  const currentDuration = useCallback(() => {
    if (inputModeRef.current) return inputDurationRef.current;
    const note = selectedNote();
    const type = note?.querySelector("type")?.textContent;
    return type ? { type, dots: note.querySelectorAll(":scope > dot").length } : null;
  }, [inputDurationRef, inputModeRef, selectedNote]);
  const toggleDot = useCallback(() => {
    const current = currentDuration();
    if (current) changeDuration(current.type, current.dots ? 0 : 1);
  }, [changeDuration, currentDuration]);
  const scaleDuration = useCallback(
    (direction) => {
      const current = currentDuration();
      const type = current && neighbourDuration(current.type, direction);
      if (type) changeDuration(type, current.dots);
    },
    [changeDuration, currentDuration]
  );

  /** Alteración: en modo escritura, para la próxima nota; si no, se pone o se quita en la seleccionada. */
  const changeAlter = useCallback(
    (alter) => {
      if (inputModeRef.current) {
        setPendingAlter(pendingAlterRef.current === alter ? null : alter);
        return;
      }
      editSelected("alteración", (note) => {
        const current = Number(note.querySelector("pitch > alter")?.textContent || 0);
        return setAlter(note, current === alter ? keyAlterOf(note) : alter);
      });
    },
    [editSelected, inputModeRef, pendingAlterRef, setPendingAlter]
  );

  /** Ligadura: en modo escritura añade una nota igual ligada; si no, liga con la siguiente. */
  const tie = useCallback(() => {
    const note = selectedNote();
    const pitch = note?.querySelector("pitch");
    if (!pitch) {
      setSelection("Selecciona primero una nota para ligarla.");
      return;
    }
    if (inputModeRef.current) {
      writeNote(
        {
          step: pitch.querySelector("step").textContent,
          alter: Number(pitch.querySelector("alter")?.textContent || 0),
          octave: Number(pitch.querySelector("octave").textContent),
        },
        { tieFrom: note.getAttribute("id") }
      );
      return;
    }
    if (!hasTieStart(note) && !tieTarget(note)) {
      setSelection("La nota siguiente no tiene la misma altura: no se puede ligar.");
      return;
    }
    editSelected("ligadura", toggleTie, () => true);
  }, [editSelected, inputModeRef, selectedNote, writeNote]);

  const addToChord = useCallback(
    (step) => {
      if (editSelected("acorde", (note) => addChordNote(note, step, pendingAlterRef.current))) {
        setPendingAlter(null);
      }
    },
    [editSelected, pendingAlterRef, setPendingAlter]
  );
  const interval = useCallback(
    (size) => editSelected("intervalo", (note) => addInterval(note, size)),
    [editSelected]
  );

  /** Supr: una nota pasa a silencio. Los silencios no se borran (como en MuseScore). */
  const removeNote = useCallback(() => {
    const note = selectedNote();
    if (note && isHiddenRest(note)) {
      // El relleno del OMR (en gris) se quita con su tiempo: no es una nota de verdad.
      editSelected("quitar relleno", removeWithTime);
      return;
    }
    if (note?.querySelector(":scope > time-modification") && !note.querySelector("pitch")) {
      if (tupletIsRests(note)) editSelected("quitar grupo", mergeTuplet, () => true);
      else
        setSelection("Los silencios no se borran. Ctrl+Supr quita el grupo entero con su tiempo.");
      return;
    }
    if (note && !note.querySelector("pitch")) {
      setSelection("Los silencios no se borran: Ctrl+Supr lo quita con su tiempo.");
      return;
    }
    editSelected("borrar", deleteNote);
  }, [editSelected, selectedNote]);
  const removeNoteWithTime = useCallback(() => {
    if (selectedNote()?.querySelector(":scope > time-modification")) {
      editSelected("quitar grupo con su tiempo", removeTupletWithTime, () => true);
      return;
    }
    editSelected("quitar con su tiempo", removeWithTime);
  }, [editSelected, selectedNote]);

  // ------------------------------------------------------------ navegación

  /** Índice (en la primera parte) del compás `number`, o -1. */
  const measureIndexOf = useCallback(
    (number) =>
      xmlDocRef.current
        ? scoreMeasures(xmlDocRef.current).findIndex((m) => m.getAttribute("number") === number)
        : -1,
    []
  );

  /**
   * ←→: el cursor (modo escritura) o la selección. Con un compás seleccionado,
   * selecciona su primera nota (como en MuseScore).
   */
  const move = useCallback(
    (direction) => {
      if (inputModeRef.current) {
        placeCursor(stepCursor(xmlDocRef.current, cursorRef.current, direction));
        return;
      }
      const note = selectedNote();
      let next = note && adjacentNote(note, direction);
      if (!note && selectedMeasureRef.current != null) {
        const index = measureIndexOf(selectedMeasureRef.current);
        const cursor = index >= 0 && cursorAtMeasure(xmlDocRef.current, 0, index);
        const event = cursor && resolveCursor(xmlDocRef.current, cursor)?.event;
        next = event?.el.tagName === "note" ? event.el : null;
      }
      if (!next) return;
      select(next.getAttribute("id"));
      containerRef.current
        .querySelector(`[data-en="${selectedRef.current}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    [inputModeRef, measureIndexOf, placeCursor, select, selectedNote]
  );

  /** Ctrl+←→: al principio del compás siguiente o anterior. */
  const moveMeasure = useCallback(
    (direction) => {
      const xmlDoc = xmlDocRef.current;
      const note = selectedNote();
      const from = inputModeRef.current ? cursorRef.current : note ? cursorAt(note) : null;
      const target = from && measureCursor(xmlDoc, from, direction);
      if (!target) return;
      if (inputModeRef.current) {
        placeCursor(target);
        return;
      }
      const event = resolveCursor(xmlDoc, target)?.event;
      if (event?.el.tagName === "note") select(event.el.getAttribute("id"));
    },
    [inputModeRef, placeCursor, select, selectedNote]
  );

  /** Alt+↑↓: nota de arriba o de abajo del acorde. */
  const moveInChord = useCallback(
    (direction) => {
      const note = selectedNote();
      const next = note && chordNeighbour(note, direction);
      if (next) select(next.getAttribute("id"));
    },
    [select, selectedNote]
  );

  /** Une el compás seleccionado con el siguiente (para quitar una barra falsa del OMR). */
  const mergeMeasure = useCallback(() => {
    const number = selectedMeasureRef.current;
    const measure = scoreMeasures(xmlDocRef.current).find(
      (m) => m.getAttribute("number") === number
    );
    if (!measure) {
      setSelection("Toca primero un compás.");
      return;
    }
    // Puede tocar todas las partes: el comando guarda la partitura entera.
    const command = editElement(
      xmlDocRef.current.documentElement,
      () => mergeMeasureWithNext(measure),
      "unir compases"
    );
    if (!apply(command)) {
      setSelection("No hay un compás siguiente con el que unirlo.");
      return;
    }
    highlightSelected();
    selectMeasure(number);
    const reasons = doubtsRef.current.get(number)?.reasons.join(" ");
    setSelection(`Compás ${number} unido con el siguiente.${reasons ? ` ${reasons}` : ""}`);
  }, [apply, highlightSelected, selectMeasure]);

  // ------------------------------------------------------------ marcas (paletas)

  /**
   * Grupo irregular (Ctrl+2–9). Fuera del modo escritura convierte la nota
   * seleccionada; en modo escritura, como MuseScore, crea el grupo con la figura
   * elegida en el cursor y deja el cursor en su primera nota para rellenarlo.
   */
  const tupletAction = useCallback(
    (actual, normal) => {
      const xmlDoc = xmlDocRef.current;
      if (!xmlDoc) return;
      const known = TUPLETS[actual];
      const name =
        !normal || known?.normal === normal
          ? (known?.label ?? `Grupo ${actual}`)
          : `Grupo ${actual}:${normal}`;
      if (!inputModeRef.current) {
        editSelected(
          name.toLowerCase(),
          (note) => makeTuplet(note, actual, normal),
          () => true
        );
        return;
      }
      const cursor = cursorRef.current;
      const { type, dots } = inputDurationRef.current;
      const insert = insertModeRef.current;
      const plan = planWrite(xmlDoc, cursor, { type, dots, insert });
      if (plan.reason || plan.tuplet) {
        setSelection(plan.reason || "El cursor ya está dentro de un grupo irregular.");
        return;
      }
      const part = resolveCursor(xmlDoc, cursor).measure.parentNode;
      const command = editElement(
        part,
        () => {
          const written = writeAtCursor(xmlDoc, cursor, { pitch: null, type, dots, insert });
          if (!written) return false;
          return makeTuplet(findNote(xmlDoc, written.noteId), actual, normal);
        },
        name.toLowerCase()
      );
      if (!apply(command)) {
        if (command.result?.reason) setSelection(command.result.reason);
        return;
      }
      // Como en MuseScore, se sigue escribiendo con la figura de las notas del grupo.
      const first = findNote(xmlDoc, command.result);
      const memberType = first?.querySelector(":scope > type")?.textContent;
      if (memberType) {
        setInputDuration({
          type: memberType,
          dots: first.querySelectorAll(":scope > dot").length,
        });
      }
      placeCursor(cursor);
      setSelection(`${name}: escribe sus notas (el cursor está en la primera).`);
    },
    [
      apply,
      editSelected,
      inputDurationRef,
      inputModeRef,
      insertModeRef,
      placeCursor,
      setInputDuration,
    ]
  );

  /** Marcas de la nota seleccionada (paletas y atajos de MuseScore). */
  const noteAction = useCallback(
    (kind, value) => {
      if (kind === "dynamic") editSelected(`dinámica ${value}`, (note) => setDynamic(note, value));
      else if (kind === "articulation")
        editSelected("articulación", (note) => toggleArticulation(note, value));
      else if (kind === "fermata") editSelected("calderón", toggleFermata);
      else if (kind === "slur") {
        // La ligadura puede acabar en el compás siguiente: se guarda la parte.
        if (!editSelected("ligadura de expresión", toggleSlur, () => true) && selectedRef.current) {
          setSelection("No hay una nota siguiente a la que ligarla.");
        }
      } else if (kind === "ornament") {
        editSelected("ornamento", (note) => toggleOrnament(note, value));
      } else if (kind === "arpeggio") {
        if (!editSelected("arpegio", toggleArpeggio) && selectedRef.current) {
          setSelection("El arpegio es para acordes: selecciona una nota de un acorde.");
        }
      } else if (kind === "grace") {
        const slash = value !== "appoggiatura";
        if (
          !editSelected(slash ? "acciaccatura" : "appoggiatura", (note) =>
            addGraceNote(note, { slash })
          ) &&
          selectedRef.current
        ) {
          setSelection("Las notas de adorno van delante de una nota, no de un silencio.");
        }
      } else if (kind === "beam") {
        const mutate = { start: breakBeam, join: joinBeam, none: removeBeam, auto: resetBeams }[
          value
        ];
        if (mutate && !editSelected("barra de unión", mutate) && selectedRef.current) {
          setSelection(
            beamState(selectedNote()) === null
              ? "Las barras de unión son para corcheas y figuras menores."
              : "La barra ya está así."
          );
        }
      } else if (kind === "tuplet") {
        tupletAction(value?.actual ?? value, value?.normal);
      } else if (kind === "group") {
        const label = `agrupar como ${TUPLETS[value]?.label.toLowerCase() ?? "grupo"}`;
        if (
          editSelected(
            label,
            (note) => groupAsTuplet(note, value),
            () => true
          )
        ) {
          setSelection(`${TUPLETS[value]?.label ?? "Grupo"} agrupado: las notas no cambian.`);
        }
      }
    },
    [editSelected, selectedNote, tupletAction]
  );

  /**
   * Edita el compás seleccionado con `mutate(measure)`. `scope` es lo que guarda el
   * comando para deshacer: el compás, la parte (cambios que siguen en los compases
   * siguientes) o la partitura (todas las partes). Devuelve el comando o null.
   */
  const editMeasure = useCallback(
    (label, scope, mutate) => {
      const xmlDoc = xmlDocRef.current;
      const measure = measureInPart(xmlDoc, selectedRef.current, selectedMeasureRef.current);
      if (!measure) {
        setSelection("Toca primero un compás (o una nota del compás).");
        return null;
      }
      const target =
        scope === "measure"
          ? measure
          : scope === "part"
            ? measure.parentNode
            : xmlDoc.documentElement;
      const command = editElement(target, () => mutate(measure), label);
      if (!apply(command)) {
        if (command.result?.reason) setSelection(command.result.reason);
        return null;
      }
      select(selectedRef.current);
      return command;
    },
    [apply, select]
  );

  /** Marcas y cambios del compás seleccionado (paletas y atajos). */
  const measureAction = useCallback(
    (kind, value) => {
      const staff =
        findNote(xmlDocRef.current, selectedRef.current)?.querySelector(":scope > staff")
          ?.textContent || "1";
      const options = { reread: rereadRef.current };
      switch (kind) {
        case "hairpin":
          editMeasure("regulador", "part", (m) => setHairpin(m, value, staff));
          break;
        case "barline":
          editMeasure("barra", "measure", (m) => setBarline(m, value));
          break;
        case "repeat":
          editMeasure("repetición", "measure", (m) => toggleRepeat(m, value));
          break;
        case "ending":
          editMeasure("casilla", "part", (m) => toggleEnding(m, value));
          break;
        case "jump":
          editMeasure("salto", "measure", (m) => toggleJump(m, value));
          break;
        case "clef":
          if (editMeasure("clave", "part", (m) => setClef(m, value, staff, options))) {
            setSelection(
              options.reread
                ? "Clave cambiada: las notas se han releído con la clave nueva."
                : "Clave cambiada: las notas conservan su altura."
            );
          }
          break;
        case "key":
          if (editMeasure("armadura", "score", (m) => setKey(m, value, options))) {
            setSelection(
              options.reread
                ? "Armadura cambiada: las notas se han releído con la armadura nueva."
                : "Armadura cambiada: las notas conservan su altura."
            );
          }
          break;
        case "time":
          editMeasure("compás", "score", (m) => setTimeSignature(m, value));
          break;
        case "insert": {
          const command = editMeasure("insertar compás", "score", (m) =>
            insertMeasure(m, { before: value === "before" })
          );
          if (command) {
            select(null);
            selectMeasure(command.result);
            scrollToMeasure(command.result, "nearest");
            setSelection(`Compás ${command.result} insertado: escribe en él con N.`);
          }
          break;
        }
        case "delete": {
          const number = selectedMeasureRef.current;
          const measures = scoreMeasures(xmlDocRef.current);
          const index = measures.findIndex((m) => m.getAttribute("number") === number);
          const neighbour = measures[index + 1] || measures[index - 1];
          const neighbourNumber = neighbour?.getAttribute("number") ?? null;
          if (editMeasure("borrar compás", "score", deleteMeasure)) {
            select(null);
            selectMeasure(neighbourNumber);
            setSelection(`Compás ${number} borrado (Ctrl+Z para deshacer).`);
          } else if (index >= 0) {
            setSelection("No se puede borrar el único compás.");
          }
          break;
        }
        case "merge":
          mergeMeasure();
          break;
        case "trimPadding":
          if (editMeasure("quitar relleno", "measure", (m) => trimPadding(m, { all: true }))) {
            setSelection(
              "Relleno invisible quitado: ahora el aviso dice si faltan notas de verdad."
            );
          } else if (selectedMeasureRef.current != null) {
            setSelection("Este compás no tiene relleno invisible.");
          }
          break;
        case "text":
        case "tempo": {
          // En la nota seleccionada o, si solo hay compás, al principio del compás.
          const anchor = (m) => {
            const note = findNote(xmlDocRef.current, selectedRef.current);
            return note && m.contains(note) ? note : m;
          };
          if (kind === "text") {
            editMeasure("texto", "measure", (m) =>
              toggleText(anchor(m), value.text, { below: value.below })
            );
          } else if (
            !editMeasure("tempo", "measure", (m) =>
              setTempo(anchor(m), value.bpm, value.unit, value.text)
            )
          ) {
            setSelection("Tempo no válido: pon un número de pulsos por minuto entre 10 y 400.");
          }
          break;
        }
        case "copy": {
          const measure = measureInPart(
            xmlDocRef.current,
            selectedRef.current,
            selectedMeasureRef.current
          );
          if (!measure) {
            setSelection("Toca primero el compás que quieres copiar.");
            break;
          }
          setClipboard(copyMeasure(measure));
          setSelection(
            `Compás ${measure.getAttribute("number")} copiado: selecciona otro y pulsa Ctrl+V.`
          );
          break;
        }
        case "paste": {
          const clip = clipboardRef.current;
          if (!clip) {
            setSelection("No hay nada copiado: selecciona un compás y pulsa Ctrl+C.");
            break;
          }
          if (editMeasure("pegar compás", "part", (m) => pasteMeasure(m, clip))) {
            select(null);
            selectMeasure(selectedMeasureRef.current);
            setSelection(`Pegado el compás ${clip.number}.`);
          }
          break;
        }
        case "repeatMeasure": {
          const command = editMeasure("repetir compás", "part", repeatMeasure);
          if (command) {
            select(null);
            selectMeasure(command.result);
            scrollToMeasure(command.result, "nearest");
            setSelection(`Compás repetido en el ${command.result}.`);
          } else if (selectedMeasureRef.current != null) {
            setSelection("No hay un compás siguiente donde repetirlo.");
          }
          break;
        }
        default:
      }
    },
    [
      clipboardRef,
      editMeasure,
      mergeMeasure,
      rereadRef,
      scrollToMeasure,
      select,
      selectMeasure,
      setClipboard,
    ]
  );

  /** Quita (o invierte, alarga) una marca de la lista «En la selección» de las paletas. */
  const markAction = useCallback(
    (scope, key, action) => {
      if (scope === "note") {
        editSelected(
          action === "ungroup" ? "separar grupo" : "quitar marca",
          (note) => removeNoteMark(note, key, action),
          () => key === "slur" || key === "tuplet"
        );
        return;
      }
      const label = { invert: "invertir regulador", extend: "alargar regulador" }[action];
      editMeasure(label || "quitar marca", "score", (m) => measureMarkAction(m, key, action));
    },
    [editMeasure, editSelected]
  );

  const undo = useCallback(() => {
    const command = historyRef.current?.undo();
    if (!command) return;
    afterChange();
    select(selectedRef.current, `Deshecho: ${command.label}`);
  }, [afterChange, select]);

  const redo = useCallback(() => {
    const command = historyRef.current?.redo();
    if (!command) return;
    afterChange();
    select(selectedRef.current, `Rehecho: ${command.label}`);
  }, [afterChange, select]);

  // ------------------------------------------------------------ avisos

  /** Va al aviso `issue`: selecciona su compás y lo deja a la vista. */
  const goToIssue = useCallback(
    (issue) => {
      if (!issue) return;
      if (inputModeRef.current) stopInput();
      select(null);
      selectMeasure(issue.number, issue.key);
      setCurrentIssue(issue.key);
      setSelection(null);
      scrollToMeasure(issue.number);
      if (panelRef.current && (rootRef.current?.clientWidth || 0) < SIDE_PANEL_MIN_WIDTH) {
        setPanel(null); // en el móvil el panel tapa la partitura
      }
    },
    [
      inputModeRef,
      panelRef,
      scrollToMeasure,
      select,
      selectMeasure,
      setCurrentIssue,
      setPanel,
      stopInput,
    ]
  );

  /**
   * ◀ ▶ (F8 / Mayús+F8): aviso sin ignorar anterior o siguiente, en el orden de
   * la partitura. Se parte del aviso que se está mirando o, si ya no existe (se
   * ha corregido), del compás seleccionado.
   */
  const stepIssue = useCallback(
    (direction) => {
      const all = issuesRef.current;
      const active = all.filter((issue) => !issue.dismissed);
      if (!active.length) {
        setSelection("No quedan avisos por resolver.");
        return;
      }
      const position = all.findIndex((issue) => issue.key === currentIssueRef.current);
      let target = null;
      if (position >= 0) {
        for (let step = 1; step <= all.length && !target; step++) {
          const candidate =
            all[(((position + direction * step) % all.length) + all.length) % all.length];
          if (!candidate.dismissed) target = candidate;
        }
      } else {
        const current = measureIndexOf(selectedMeasureRef.current);
        const order = (issue) => measureIndexOf(issue.number);
        target =
          direction > 0
            ? active.find((issue) => order(issue) >= current) || active[0]
            : [...active].reverse().find((issue) => current >= 0 && order(issue) <= current) ||
              active.at(-1);
      }
      goToIssue(target);
    },
    [currentIssueRef, goToIssue, measureIndexOf]
  );

  /** Ignora el aviso `key` (no era un error) o lo vuelve a tener en cuenta. Se puede deshacer. */
  const setDismissed = useCallback(
    (key, on) =>
      apply(
        toggleInSet(
          () => dismissedRef.current,
          (next) => {
            dismissedRef.current = next;
          },
          key,
          on,
          on ? "ignorar aviso" : "restaurar aviso"
        )
      ),
    [apply]
  );

  /** «Ignorar»: descarta el aviso y pasa al siguiente para revisar deprisa. */
  const ignoreIssue = useCallback(
    (key) => {
      setCurrentIssue(key); // se sigue desde este, aunque se mirara otro
      if (!setDismissed(key, true)) return;
      if (issuesRef.current.some((issue) => !issue.dismissed)) {
        stepIssue(1);
        setSelection("Aviso ignorado (Ctrl+Z para deshacer).");
      } else {
        setCurrentIssue(null);
        refreshMeasureSelection();
        setSelection("Aviso ignorado. No quedan avisos: guarda para marcarla como corregida.");
      }
    },
    [refreshMeasureSelection, setCurrentIssue, setDismissed, stepIssue]
  );

  /** Arreglo rápido de un aviso de duración: escribir notas desde el principio del compás. */
  const writeInMeasure = useCallback(
    (number) => {
      select(null);
      selectMeasure(number);
      startInput();
    },
    [select, selectMeasure, startInput]
  );

  // ------------------------------------------------------------ guardar, zoom, exportar

  /** Guarda una versión nueva con el estado de la revisión. Devuelve si se guardó. */
  const handleSave = useCallback(async () => {
    if (!xmlDocRef.current || savingRef.current || !onSaveRef.current) return false;
    if (!historyRef.current?.isDirty) {
      setSelection("No hay cambios que guardar.");
      return true;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await onSaveRef.current({
        musicxml: serializeScore(xmlDocRef.current),
        review: reviewState(),
      });
      if (result?.ok) {
        historyRef.current.markSaved();
        setHistoryState((previous) => ({ ...previous, dirty: false }));
      }
      setSelection(result?.message || null);
      return Boolean(result?.ok);
    } catch (error) {
      setSelection(`Error al guardar: ${error.message}`);
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [reviewState]);

  /** Zoom: un nivel más (1), uno menos (-1) o al 100 % (0). */
  const changeZoom = useCallback(
    (direction) => {
      const current = zoomRef.current;
      const index = ZOOM_LEVELS.indexOf(current);
      const next =
        direction === 0
          ? 100
          : ZOOM_LEVELS[
              Math.min(Math.max((index < 0 ? 3 : index) + direction, 0), ZOOM_LEVELS.length - 1)
            ];
      if (next === current) return;
      setZoom(next);
      try {
        window.localStorage?.setItem(ZOOM_STORAGE_KEY, String(next));
      } catch {
        // Sin almacenamiento local el zoom no se recuerda, pero funciona.
      }
      if (!toolkitRef.current || !xmlDocRef.current || !historyRef.current) return;
      render();
      const container = containerRef.current;
      const focus = selectedRef.current
        ? container.querySelector(`[data-en="${selectedRef.current}"]`)
        : measureElement(container, selectedMeasureRef.current);
      focus?.scrollIntoView?.({ block: "center", inline: "nearest" });
    },
    [render, setZoom, zoomRef]
  );

  // Al abrir o cerrar un panel cambia el sitio de la partitura: se deja a la vista
  // lo seleccionado (en el móvil el panel ocupa la mitad de abajo).
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !historyRef.current) return;
    const focus = selectedRef.current
      ? container.querySelector(`[data-en="${selectedRef.current}"]`)
      : measureElement(container, selectedMeasureRef.current);
    focus?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [panel]);

  // Ctrl + rueda (o pellizco en el panel táctil del portátil): zoom, como en MuseScore.
  const changeZoomRef = useRef(changeZoom);
  useEffect(() => {
    changeZoomRef.current = changeZoom;
  }, [changeZoom]);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let last = 0;
    const handleWheel = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      const now = Date.now();
      if (now - last < 150) return; // el pellizco manda muchos eventos seguidos
      last = now;
      changeZoomRef.current(event.deltaY < 0 ? 1 : -1);
    };
    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

  // Petición de exportar desde la pantalla: se guardan antes los cambios para
  // que el archivo exportado sea lo que se ve, y se responde con los avisos que quedan.
  const handleSaveRef = useRef(handleSave);
  useEffect(() => {
    handleSaveRef.current = handleSave;
  }, [handleSave]);
  const lastExportRef = useRef(exportRequest);
  useEffect(() => {
    if (!exportRequest || exportRequest === lastExportRef.current) return;
    lastExportRef.current = exportRequest;
    (async () => {
      const dirty = Boolean(historyRef.current?.isDirty);
      const saved = dirty ? await handleSaveRef.current() : true;
      report({ type: "export", saved, warnings: reviewState().warnings });
    })();
  }, [exportRequest, report, reviewState]);

  // Qué hace cada acción de teclado (ver editorKeys.js). Las que necesitan una
  // nota seleccionada la piden con editSelected.
  const handlers = useMemo(
    () => ({
      undo,
      redo,
      toggleInput,
      toggleInsert,
      escape: () => {
        if (inputModeRef.current) stopInput();
        else if (selectedRef.current || selectedMeasureRef.current != null) {
          select(null);
          selectMeasure(null);
          setSelection(null);
        } else if (panelRef.current) setPanel(null);
      },
      pitch: transpose,
      octave: (direction) => transpose(12 * direction),
      diatonic,
      chordNote: moveInChord,
      move,
      measure: moveMeasure,
      delete: removeNote,
      // Con un compás seleccionado (sin nota), Ctrl+Supr lo borra, como en MuseScore.
      deleteWithTime: () => (selectedRef.current ? removeNoteWithTime() : measureAction("delete")),
      slur: () => noteAction("slur"),
      articulation: (name) => noteAction("articulation", name),
      hairpin: (type) => measureAction("hairpin", type),
      insertMeasure: () => measureAction("insert", "before"),
      tuplet: (actual) => noteAction("tuplet", actual),
      copy: () => measureAction("copy"),
      paste: () => measureAction("paste"),
      repeat: () => measureAction("repeatMeasure"),
      grace: () => noteAction("grace", "acciaccatura"),
      palettes: () => setPanel(panelRef.current === "palettes" ? null : "palettes"),
      note: (step) => writeNote({ step }),
      addToChord,
      interval,
      duration: (type) => changeDuration(type, 0),
      rest: () => writeNote(null),
      dot: toggleDot,
      accidental: changeAlter,
      tie,
      respell,
      longer: () => scaleDuration(1),
      shorter: () => scaleDuration(-1),
      save: handleSave,
      zoom: changeZoom,
      issue: stepIssue,
    }),
    [
      undo,
      redo,
      toggleInput,
      toggleInsert,
      inputModeRef,
      stopInput,
      select,
      selectMeasure,
      panelRef,
      setPanel,
      transpose,
      diatonic,
      moveInChord,
      move,
      moveMeasure,
      removeNote,
      removeNoteWithTime,
      writeNote,
      addToChord,
      interval,
      changeDuration,
      toggleDot,
      changeAlter,
      tie,
      respell,
      scaleDuration,
      handleSave,
      changeZoom,
      stepIssue,
      noteAction,
      measureAction,
    ]
  );

  // Teclado (web y teclados físicos), con los atajos de MuseScore.
  useEffect(() => {
    const handleKey = (event) => {
      if (event.target?.closest?.("input, textarea, [contenteditable]")) return;
      if (!xmlDocRef.current) return;
      const action = keyAction(event);
      if (!action) return;
      event.preventDefault();
      handlers[action[0]]?.(action[1]);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handlers]);

  /** Explicación de los avisos sin ignorar del compás `number` (o null si no tiene). */
  const doubtText = (number) => doubtsRef.current.get(number)?.reasons.join(" ") || null;

  const handleTap = (event) => {
    const el = findTappedNote(containerRef.current, event);
    const measureEl = (el || event.target).closest?.("g.measure");
    const number = measureEl?.dataset.number ?? null;
    if (inputModeRef.current) {
      // En modo escritura, tocar mueve el cursor.
      if (number != null) selectMeasure(number);
      const note = el && findNote(xmlDocRef.current, el.dataset.en);
      const target = note
        ? cursorAt(note)
        : measureEl && cursorAtMeasure(xmlDocRef.current, 0, Number(measureEl.dataset.index));
      placeCursor(target);
      return;
    }
    // Tocar una dinámica, un regulador, un texto o una casilla selecciona su compás
    // y abre las paletas, donde se ve la marca para quitarla o cambiarla.
    const mark = event.target.closest?.("g.dynam, g.hairpin, g.dir, g.tempo, g.ending, g.reh");
    if (mark) {
      const markMeasure = mark.closest("g.measure") || mark.querySelector("g.measure");
      select(null);
      selectMeasure(markMeasure?.dataset.number ?? number);
      setPanel("palettes");
      return;
    }
    if (!el) {
      // Tocar el hueco de un compás lo selecciona entero (como en MuseScore); fuera, nada.
      select(null);
      selectMeasure(number);
      setSelection(number != null && !doubtText(number) ? `Compás ${number} seleccionado` : null);
      return;
    }
    select(el.dataset.en);
    report({ type: "select", id: el.dataset.en });
  };

  /** Confirma (o corrige) el compás que dedujo el motor: queda escrito en la partitura. */
  const handleConfirmTime = (value) => {
    const time = firstTime(xmlDocRef.current);
    if (!time) return;
    if (apply(editElement(time, (el) => setTime(el, value), "compás"))) {
      setSelection(`Compás fijado en ${value}.`);
    }
  };

  // ------------------------------------------------------------ interfaz

  const { canUndo, canRedo, dirty } = historyState;
  // Lo que marcan los botones: en modo escritura, la figura y la alteración con las
  // que se va a escribir; si no, las de la nota seleccionada.
  const shown = inputMode
    ? { ...inputDuration, alter: pendingAlter }
    : (selectedInfo ?? { type: null, dots: 0, alter: null });
  const enabled = inputMode || !!selectedInfo;
  const paletteStyle = (active, on = enabled) => ({
    ...styles.paletteButton,
    ...(active ? styles.paletteActive : null),
    opacity: on ? 1 : 0.4,
  });
  const modeText = inputMode
    ? `${insertMode ? "Insertando" : "Escribiendo"}: ${DURATION_NAMES[inputDuration.type]}` +
      `${inputDuration.dots ? " con puntillo" : ""}` +
      `${pendingAlter != null ? ` ${ACCIDENTAL_BUTTONS.find(([a]) => a === pendingAlter)[1]}` : ""}`
    : null;

  // Avisos del compás seleccionado y el que se está mirando.
  const measureIssueList = activeIssues.filter((issue) => issue.number === selectedMeasure);
  const focused =
    measureIssueList.find((issue) => issue.key === currentIssue) || measureIssueList[0] || null;
  const focusedPosition = focused ? activeIssues.indexOf(focused) + 1 : 0;
  const dismissedIssues = issues.filter((issue) => issue.dismissed);
  const sidePanel = rootWidth >= SIDE_PANEL_MIN_WIDTH;
  // Barra superior compacta en el móvil (solo iconos y números).
  const compact = rootWidth > 0 && rootWidth < 480;

  const issueStrip = focused && (
    <div style={{ ...styles.issueStrip, borderLeftColor: KIND_COLORS[focused.kind].fg }}>
      <div style={styles.issueStripText}>
        <span style={{ ...styles.kindChip, ...kindChipStyle(focused.kind) }}>
          Compás {focused.number} · {ISSUE_LABELS[focused.kind]}
        </span>
        <span style={styles.issueText}>
          {focused.text}
          {measureIssueList.length > 1
            ? ` (y ${measureIssueList.length - 1} más en este compás)`
            : ""}
        </span>
      </div>
      <div style={styles.issueActions}>
        {focused.kind === "bar" && (
          <button
            style={styles.actionButton}
            onClick={mergeMeasure}
            title="Quita la barra: el compás se une con el siguiente"
          >
            Unir con el siguiente
          </button>
        )}
        {focused.kind === "symbols" && (
          <button
            style={styles.actionButton}
            onClick={() => setPanel("palettes")}
            title="Para corregir dinámicas, barras, repeticiones, claves…"
          >
            <PaletteIcon /> Paletas
          </button>
        )}
        {focused.kind === "length" && (
          <button
            style={styles.actionButton}
            onClick={() => writeInMeasure(focused.number)}
            title="Modo escritura desde el principio del compás"
          >
            <PencilIcon /> Escribir notas
          </button>
        )}
        {focused.kind === "length" && padded.has(focused.number) && (
          <button
            style={styles.actionButton}
            onClick={() => {
              selectMeasure(focused.number);
              measureAction("trimPadding");
            }}
            title="Quita los silencios grises que puso el OMR (con su tiempo)"
          >
            Quitar relleno
          </button>
        )}
        <button
          style={styles.ghostButton}
          onClick={() => ignoreIssue(focused.key)}
          title="No es un error: deja de avisar (se puede deshacer)"
        >
          Ignorar
        </button>
      </div>
    </div>
  );

  const issuePanel = panelOpen && (
    <aside
      style={sidePanel ? styles.panelSide : styles.panelOverlay}
      aria-label="Avisos de la partitura"
    >
      <div style={styles.panelHeader}>
        <div>
          <div style={styles.panelTitle}>Avisos</div>
          <div style={styles.panelSubtitle}>
            {activeIssues.length
              ? `${countText(activeIssues.length, "aviso", "avisos")} por resolver`
              : "Todo resuelto"}
          </div>
        </div>
        <button
          style={styles.iconButton}
          onClick={() => setPanel(null)}
          title="Cerrar"
          aria-label="Cerrar los avisos"
        >
          <CloseIcon />
        </button>
      </div>
      <div style={styles.tabs} role="tablist">
        {[
          ["open", `Por resolver · ${activeIssues.length}`],
          ["dismissed", `Ignorados · ${dismissedIssues.length}`],
        ].map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={panelTab === value}
            style={{ ...styles.tab, ...(panelTab === value ? styles.tabActive : null) }}
            onClick={() => setPanelTab(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div style={styles.panelList}>
        {(panelTab === "open" ? activeIssues : dismissedIssues).map((issue) => (
          <div
            key={issue.key}
            style={{
              ...styles.issueRow,
              ...(issue.key === focused?.key ? styles.issueRowActive : null),
            }}
          >
            <button style={styles.issueRowMain} onClick={() => goToIssue(issue)}>
              <span style={{ ...styles.kindChip, ...kindChipStyle(issue.kind) }}>
                Compás {issue.number} · {ISSUE_LABELS[issue.kind]}
              </span>
              <span style={styles.issueRowText}>{issue.text}</span>
            </button>
            <button
              style={styles.ghostButton}
              onClick={() =>
                issue.dismissed ? setDismissed(issue.key, false) : ignoreIssue(issue.key)
              }
              title={issue.dismissed ? "Volver a avisar" : "No es un error: deja de avisar"}
            >
              {issue.dismissed ? "Restaurar" : "Ignorar"}
            </button>
          </div>
        ))}
        {panelTab === "open" && !activeIssues.length && (
          <div style={styles.emptyState}>
            <span style={styles.emptyIcon}>
              <CheckIcon size={22} />
            </span>
            <div style={styles.emptyTitle}>No quedan avisos</div>
            <div style={styles.emptyText}>
              {dirty
                ? "Guarda para marcar la partitura como corregida."
                : "La partitura está marcada como corregida."}
            </div>
          </div>
        )}
        {panelTab === "dismissed" && !dismissedIssues.length && (
          <div style={styles.emptyText}>
            Aquí aparecen los avisos que ignores porque no eran errores.
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <div ref={rootRef} style={styles.root}>
      <style>
        {`.pad, .pad * { fill: ${PADDING_COLOR}; }` +
          `.sel, .sel * { fill: ${SELECTION_COLOR} !important; stroke: ${SELECTION_COLOR} !important; }` +
          ".input-cursor, .measure-sel { pointer-events: none; }" +
          "button:focus-visible { outline: 2px solid #6D4AF0; outline-offset: 1px; }"}
      </style>
      <div style={styles.toolbar}>
        <button
          style={{ ...styles.iconButton, opacity: canUndo ? 1 : 0.4 }}
          disabled={!canUndo}
          onClick={undo}
          title="Deshacer (Ctrl+Z)"
          aria-label="Deshacer"
        >
          <UndoIcon />
        </button>
        <button
          style={{ ...styles.iconButton, opacity: canRedo ? 1 : 0.4 }}
          disabled={!canRedo}
          onClick={redo}
          title="Rehacer (Ctrl+Mayús+Z)"
          aria-label="Rehacer"
        >
          <UndoIcon redo />
        </button>
        <span style={styles.separator} />
        {ready && (
          <button
            style={{
              ...styles.button,
              ...(activeIssues.length ? styles.issuesButton : styles.issuesDone),
              ...(panelOpen ? styles.issuesButtonOpen : null),
            }}
            onClick={() => setPanel(panelOpen ? null : "issues")}
            title="Lista de avisos de la partitura"
            aria-label={
              activeIssues.length ? countText(activeIssues.length, "aviso", "avisos") : "Sin avisos"
            }
            aria-expanded={panelOpen}
          >
            {activeIssues.length ? <AlertIcon /> : <CheckIcon />}
            <span>
              {activeIssues.length
                ? compact
                  ? activeIssues.length
                  : countText(activeIssues.length, "aviso", "avisos")
                : compact
                  ? ""
                  : "Sin avisos"}
            </span>
          </button>
        )}
        {ready && (
          <button
            style={{ ...styles.button, ...(panel === "palettes" ? styles.palettesOpen : null) }}
            onClick={() => setPanel(panel === "palettes" ? null : "palettes")}
            title="Paletas: dinámicas, articulaciones, barras, repeticiones, claves, armaduras y compases (F9)"
            aria-expanded={panel === "palettes"}
            aria-label="Paletas"
          >
            <PaletteIcon />
            {!compact && <span>Paletas</span>}
          </button>
        )}
        <span style={styles.spacer} />
        {canSave && (
          <button
            style={{ ...styles.button, ...styles.save, opacity: dirty && !saving ? 1 : 0.55 }}
            disabled={!dirty || saving}
            onClick={handleSave}
            title="Guardar una versión nueva (Ctrl+S)"
          >
            {saving ? "Guardando…" : dirty ? "Guardar" : "Guardado"}
          </button>
        )}
      </div>
      <div style={styles.palette}>
        <button
          style={paletteStyle(inputMode, true)}
          onClick={toggleInput}
          title="Modo escritura de notas (N; Esc para salir)"
        >
          <PencilIcon />
        </button>
        <span style={styles.separator} />
        {DURATION_BUTTONS.map(([type, title]) => (
          <button
            key={type}
            style={paletteStyle(shown.type === type)}
            disabled={!enabled}
            onClick={() => changeDuration(type, 0)}
            title={title}
          >
            <NoteIcon type={type} />
          </button>
        ))}
        <button
          style={paletteStyle(shown.dots > 0)}
          disabled={!enabled}
          onClick={toggleDot}
          title="Puntillo (.)"
        >
          <span style={styles.dot}>●</span>
        </button>
        <button
          style={paletteStyle(false)}
          disabled={!enabled}
          onClick={() => writeNote(null)}
          title="Silencio (0)"
        >
          <RestIcon />
        </button>
        <span style={styles.separator} />
        {ACCIDENTAL_BUTTONS.map(([alter, label, title]) => (
          <button
            key={alter}
            style={paletteStyle(shown.alter === alter)}
            disabled={!enabled}
            onClick={() => changeAlter(alter)}
            title={title}
          >
            {label}
          </button>
        ))}
        <button style={paletteStyle(false)} disabled={!enabled} onClick={tie} title="Ligadura (T)">
          <TieIcon />
        </button>
        <span style={styles.separator} />
        <button
          style={paletteStyle(false, !!selectedInfo)}
          disabled={!selectedInfo}
          onClick={() => transpose(1)}
          title="Subir un semitono (↑; Ctrl+↑ una octava; Alt+Mayús+↑ un grado)"
        >
          ▲
        </button>
        <button
          style={paletteStyle(false, !!selectedInfo)}
          disabled={!selectedInfo}
          onClick={() => transpose(-1)}
          title="Bajar un semitono (↓; Ctrl+↓ una octava; Alt+Mayús+↓ un grado)"
        >
          ▼
        </button>
        <button
          style={paletteStyle(false, !!selectedInfo)}
          disabled={!selectedInfo}
          onClick={removeNote}
          title="Borrar: la nota pasa a silencio (Supr). Ctrl+Supr la quita con su tiempo."
        >
          Borrar
        </button>
        <span style={styles.separator} />
        <button
          style={paletteStyle(false, !!selectedMeasure)}
          disabled={!selectedMeasure}
          onClick={mergeMeasure}
          title="Unir el compás seleccionado con el siguiente: quita una barra que sobra"
        >
          Unir compás
        </button>
      </div>
      {inputMode && (
        <div style={styles.inputBar}>
          {NOTE_BUTTONS.map(([step, name]) => (
            <button
              key={step}
              style={styles.noteButton}
              onClick={() => writeNote({ step })}
              title={`${name} (${step}; Mayús+${step} la añade al acorde)`}
            >
              {name}
            </button>
          ))}
          <button
            style={{ ...styles.noteButton, ...(insertMode ? styles.paletteActive : null) }}
            onClick={toggleInsert}
            title="Modo inserción: las notas se añaden sin sobrescribir (Ctrl+I)"
          >
            Insertar
          </button>
          <span style={styles.modeText}>{modeText}</span>
          <button
            style={styles.doneButton}
            onClick={stopInput}
            title="Salir del modo escritura (Esc)"
          >
            Hecho
          </button>
        </div>
      )}
      {inferredTime && (
        <div style={styles.banner}>
          <span style={styles.bannerText}>
            La partitura no indica el compás; el motor ha supuesto {inferredTime}. ¿Cuál es?
          </span>
          {COMMON_TIMES.map((value) => (
            <button
              key={value}
              style={{ ...styles.chip, ...(value === inferredTime ? styles.chipActive : null) }}
              onClick={() => handleConfirmTime(value)}
            >
              {value}
            </button>
          ))}
        </div>
      )}
      <div style={{ ...styles.body, ...(sidePanel ? null : styles.bodyColumn) }}>
        <div ref={containerRef} style={styles.score} onClick={handleTap} />
        {issuePanel}
        {panel === "palettes" && (
          <EditorPalettes
            style={sidePanel ? styles.panelSide : styles.panelOverlay}
            target={target}
            onNote={noteAction}
            onMeasure={measureAction}
            onMark={markAction}
            clipboard={clipboard?.number ?? null}
            reread={reread}
            onReread={setReread}
            onClose={() => setPanel(null)}
          />
        )}
      </div>
      {issueStrip}
      <div style={styles.statusBar}>
        <span style={styles.statusText} title={selection || status}>
          {selection || status}
        </span>
        {activeIssues.length > 0 && (
          <span style={styles.statusGroup}>
            <button
              style={styles.statusButton}
              onClick={() => stepIssue(-1)}
              title="Aviso anterior (Mayús+F8)"
              aria-label="Aviso anterior"
            >
              <ChevronIcon direction={-1} />
            </button>
            <span style={styles.statusCount}>
              {focusedPosition
                ? `${focusedPosition}/${activeIssues.length}`
                : `${activeIssues.length}`}
            </span>
            <button
              style={styles.statusButton}
              onClick={() => stepIssue(1)}
              title="Siguiente aviso (F8)"
              aria-label="Siguiente aviso"
            >
              <ChevronIcon direction={1} />
            </button>
          </span>
        )}
        <span style={styles.statusGroup}>
          <button
            style={styles.statusButton}
            onClick={() => changeZoom(-1)}
            disabled={zoom === ZOOM_LEVELS[0]}
            title="Alejar (Ctrl+-)"
            aria-label="Alejar"
          >
            −
          </button>
          <button
            style={{ ...styles.statusButton, ...styles.zoomValue }}
            onClick={() => changeZoom(0)}
            title="Volver al 100 % (Ctrl+0)"
          >
            {zoom} %
          </button>
          <button
            style={styles.statusButton}
            onClick={() => changeZoom(1)}
            disabled={zoom === ZOOM_LEVELS.at(-1)}
            title="Acercar (Ctrl+=)"
            aria-label="Acercar"
          >
            +
          </button>
        </span>
      </div>
    </div>
  );
}

// Colores del rediseño (screens/styles/theme.js). Este componente es web (DOM
// component en nativo) y no usa StyleSheet, así que se repiten aquí.
const SELECTION_COLOR = "#6D4AF0";
/** Silencios de relleno que pone el OMR. */
const PADDING_COLOR = "#9A97A8";
const MEASURE_SELECTION_FILL = "rgba(109, 74, 240, 0.10)";
const UI = {
  text: "#1E1538",
  muted: "#5B4E7A",
  primary: "#6D4AF0",
  primarySoft: "#EEE8FF",
  border: "#E4DCF7",
  borderStrong: "#D6CAF7",
  bg: "#F7F4FD",
  warnBg: "#FFF1DC",
  warnBorder: "#F2CF94",
  warnText: "#6B4000",
  okBg: "#E3F6EC",
  okText: "#145C38",
};
// Color de cada tipo de aviso (texto oscuro sobre fondo claro, contraste AA),
// a juego con el sombreado del compás.
const KIND_COLORS = {
  length: { bg: "#FDE8EA", fg: "#9B1C2C" },
  bar: { bg: "#FFE9D1", fg: "#7A3E00" },
  symbols: { bg: "#FFF4C2", fg: "#5E4700" },
};
const kindChipStyle = (kind) => ({ background: KIND_COLORS[kind].bg, color: KIND_COLORS[kind].fg });
const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const baseButton = {
  borderRadius: 10,
  border: `1px solid ${UI.border}`,
  background: "#fff",
  color: UI.text,
  cursor: "pointer",
  fontFamily: FONT,
};

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    fontFamily: FONT,
    color: UI.text,
  },
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "6px 10px",
    background: "#fff",
    borderBottom: `1px solid ${UI.border}`,
    position: "sticky",
    top: 0,
  },
  spacer: { flex: 1 },
  button: {
    ...baseButton,
    minWidth: 44,
    minHeight: 40,
    fontSize: 14,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: "0 12px",
  },
  iconButton: {
    ...baseButton,
    border: "1px solid transparent",
    background: "transparent",
    minWidth: 40,
    minHeight: 40,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  save: {
    fontSize: 15,
    fontWeight: 600,
    padding: "0 16px",
    background: UI.primary,
    color: "#fff",
    border: `1px solid ${UI.primary}`,
  },
  issuesButton: {
    fontWeight: 600,
    background: UI.warnBg,
    color: UI.warnText,
    border: `1px solid ${UI.warnBorder}`,
  },
  issuesDone: {
    fontWeight: 600,
    background: UI.okBg,
    color: UI.okText,
    border: `1px solid ${UI.okBg}`,
  },
  issuesButtonOpen: { boxShadow: `inset 0 0 0 2px ${UI.warnText}33` },
  palettesOpen: { background: UI.primarySoft, border: `1px solid ${UI.primary}`, fontWeight: 600 },
  // Una sola fila: en el móvil se desplaza en horizontal en vez de comerse la partitura.
  palette: {
    display: "flex",
    flexWrap: "nowrap",
    overflowX: "auto",
    scrollbarWidth: "thin",
    alignItems: "center",
    gap: 4,
    padding: "6px 10px 8px",
    background: UI.bg,
    borderBottom: `1px solid ${UI.border}`,
  },
  paletteButton: {
    ...baseButton,
    border: "1px solid transparent",
    background: "transparent",
    minWidth: 40,
    minHeight: 40,
    flexShrink: 0,
    whiteSpace: "nowrap",
    fontSize: 15,
    padding: "0 6px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  paletteActive: {
    background: UI.primary,
    border: `1px solid ${UI.primary}`,
    color: "#fff",
    fontWeight: "bold",
  },
  dot: { fontSize: 9 },
  separator: {
    width: 1,
    flexShrink: 0,
    alignSelf: "stretch",
    background: UI.borderStrong,
    margin: "4px 6px",
  },
  inputBar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    padding: "6px 10px",
    background: UI.primarySoft,
    borderBottom: `1px solid ${UI.borderStrong}`,
  },
  noteButton: {
    ...baseButton,
    border: `1px solid ${UI.borderStrong}`,
    minWidth: 48,
    minHeight: 44,
    fontSize: 15,
    fontWeight: 600,
  },
  doneButton: {
    ...baseButton,
    marginLeft: "auto",
    minHeight: 40,
    padding: "0 14px",
    fontWeight: 600,
    color: UI.primary,
    border: `1px solid ${UI.borderStrong}`,
  },
  modeText: { fontSize: 13, marginLeft: 8, color: UI.muted },
  banner: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    padding: "8px 12px",
    background: UI.warnBg,
    borderBottom: `1px solid ${UI.warnBorder}`,
  },
  bannerText: { fontSize: 13, flexBasis: "100%", color: UI.warnText },
  chip: {
    ...baseButton,
    borderRadius: 999,
    border: `1px solid ${UI.warnBorder}`,
    minWidth: 52,
    minHeight: 40,
    fontSize: 15,
  },
  chipActive: { fontWeight: "bold", border: "2px solid #8A5300" },
  body: { flex: 1, display: "flex", position: "relative", minHeight: 0 },
  bodyColumn: { flexDirection: "column" },
  score: { flex: 1, overflow: "auto", background: "#fff", minWidth: 0 },
  // Panel de avisos: columna a la derecha en pantalla ancha, hoja encima en el móvil.
  panelSide: {
    width: 320,
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    borderLeft: `1px solid ${UI.border}`,
    background: "#fff",
    minHeight: 0,
  },
  // En el móvil el panel va debajo de la partitura (no encima), para poder seguir
  // tocando compases y notas mientras está abierto.
  panelOverlay: {
    height: "46%",
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    background: "#fff",
    borderTop: `1px solid ${UI.border}`,
    borderRadius: "16px 16px 0 0",
    boxShadow: "0 -8px 24px rgba(30, 21, 56, 0.16)",
  },
  panelHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 8px 6px 14px",
  },
  panelTitle: { fontSize: 16, fontWeight: 700 },
  panelSubtitle: { fontSize: 12, color: UI.muted },
  tabs: { display: "flex", gap: 6, padding: "0 12px 8px" },
  tab: {
    ...baseButton,
    borderRadius: 999,
    minHeight: 34,
    padding: "0 12px",
    fontSize: 13,
  },
  tabActive: {
    background: UI.primarySoft,
    border: `1px solid ${UI.borderStrong}`,
    fontWeight: 600,
  },
  panelList: {
    overflowY: "auto",
    padding: "0 8px 12px",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  issueRow: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: 6,
    borderRadius: 12,
    border: `1px solid ${UI.border}`,
  },
  issueRowActive: { border: `1px solid ${UI.primary}`, background: UI.primarySoft },
  issueRowMain: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 4,
    textAlign: "left",
    background: "transparent",
    border: "none",
    padding: 4,
    cursor: "pointer",
    fontFamily: FONT,
    color: UI.text,
  },
  issueRowText: { fontSize: 13, lineHeight: "18px" },
  kindChip: {
    display: "inline-block",
    alignSelf: "flex-start",
    fontSize: 12,
    fontWeight: 600,
    padding: "2px 8px",
    borderRadius: 999,
    whiteSpace: "nowrap",
  },
  emptyState: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
    padding: "20px 12px",
    textAlign: "center",
  },
  emptyIcon: {
    display: "inline-flex",
    padding: 8,
    borderRadius: 999,
    background: UI.okBg,
    color: UI.okText,
  },
  emptyTitle: { fontSize: 15, fontWeight: 600 },
  emptyText: { fontSize: 13, color: UI.muted, padding: "4px 6px" },
  // Franja del aviso que se está mirando, con sus arreglos rápidos (encima de la barra de estado).
  issueStrip: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    padding: "8px 10px",
    background: "#FFFBF5",
    borderTop: `1px solid ${UI.warnBorder}`,
    borderLeft: "4px solid",
  },
  issueStripText: {
    flex: "1 1 260px",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  issueText: { fontSize: 13, lineHeight: "18px" },
  issueActions: { display: "flex", flexWrap: "wrap", gap: 6, marginLeft: "auto" },
  actionButton: {
    ...baseButton,
    minHeight: 40,
    padding: "0 12px",
    fontSize: 14,
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    background: UI.primary,
    color: "#fff",
    border: `1px solid ${UI.primary}`,
  },
  ghostButton: {
    ...baseButton,
    minHeight: 40,
    padding: "0 12px",
    fontSize: 14,
    border: `1px solid ${UI.borderStrong}`,
  },
  // Barra de estado, como la de MuseScore: selección a la izquierda, avisos y zoom a la derecha.
  statusBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "2px 6px 2px 12px",
    minHeight: 40,
    background: UI.bg,
    borderTop: `1px solid ${UI.border}`,
  },
  statusText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: UI.muted,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  statusGroup: { display: "inline-flex", alignItems: "center", flexShrink: 0 },
  statusButton: {
    ...baseButton,
    border: "1px solid transparent",
    background: "transparent",
    minWidth: 36,
    minHeight: 36,
    fontSize: 18,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  statusCount: { fontSize: 13, fontWeight: 600, minWidth: 36, textAlign: "center" },
  zoomValue: { fontSize: 13, minWidth: 56 },
};
