"use dom";

/**
 * Visor/editor de partituras con Verovio (componente web compartido).
 *
 * En web se ejecuta como un componente React normal; en Android/iOS, Expo lo
 * monta dentro de un WebView (DOM component). La fuente de verdad es el DOM del
 * MusicXML: Verovio solo dibuja, y cada edición modifica el XML y vuelve a dibujar.
 *
 * Funciona como MuseScore (mismos atajos, ver editorKeys.js): en modo normal se
 * selecciona una nota y se corrige; con N se pasa al modo escritura, con un
 * cursor en el que se escriben notas (A–G) y silencios (0) con la figura elegida
 * (1–7), sobrescribiendo lo que haya (ver scoreInput.js). Encima de eso están las
 * comprobaciones propias de un OMR: compases dudosos, duración y relleno.
 *
 * Props:
 * - musicxml: texto MusicXML a mostrar.
 * - onEvent: acción nativa (asíncrona) que recibe métricas, la nota seleccionada y
 *   el compás seleccionado (`{ type: "measure", number }`, para la imagen original),
 *   y si hay cambios sin guardar (`{ type: "dirty", dirty }`).
 * - onSave: acción nativa (asíncrona) que recibe el MusicXML editado y devuelve
 *   `{ ok, message }`. Sin ella no se muestra el botón de guardar.
 * - confidence: confianza por compás del motor OMR (opcional, ver scoreConfidence.js):
 *   los compases dudosos se sombrean y se explican al tocarlos.
 * - original: salida original del OMR, si `musicxml` es una versión corregida. Los
 *   compases que ya no son como los leyó el OMR cuentan como corregidos y no avisan
 *   de las dudas del motor (también tras guardar y volver a abrir). Sin ella, la
 *   referencia es el propio `musicxml`.
 * - preload: solo carga Verovio, sin dibujar nada (para precargar el editor).
 *
 * Eventos de carga (por onEvent): "loading" (empieza a cargar Verovio), "ready"
 * (partitura dibujada) y "error". El indicador de carga lo pinta la pantalla.
 * - dom: opciones del WebView en nativo (las gestiona Expo).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import createVerovioModule from "verovio/wasm";
import { VerovioToolkit } from "verovio/esm";

import { EditHistory, editElement } from "./editHistory";
import { NoteIcon, PencilIcon, RestIcon, TieIcon } from "./editorIcons";
import { keyAction, neighbourDuration } from "./editorKeys";
import { combineDoubts, measureDoubts } from "./scoreConfidence";
import {
  addChordNote,
  addInterval,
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
  firstTime,
  hasTieStart,
  keyAlterOf,
  measureLengthChecks,
  measureSignatures,
  mergeMeasureWithNext,
  parseScore,
  removeWithTime,
  respellNote,
  scoreMeasures,
  serializeScore,
  setAlter,
  setDuration,
  setTime,
  stepDiatonic,
  tieTarget,
  toggleTie,
  transposeNote,
} from "./scoreModel";

const SCALE = 40;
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
 * Verovio no conserva los ids del MusicXML: se emparejan las notas dibujadas con
 * las <note> por compás, capa (voz) y orden, y se marca cada grupo con data-en.
 * Los silencios invisibles y los <forward> Verovio los dibuja como espacios
 * vacíos (g.space), así que no se cuentan en ninguno de los dos lados.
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

/** Estado de React con una ref al valor actual (para leerlo desde el manejador de teclado). */
function useRefState(initial) {
  const [value, setValue] = useState(initial);
  const ref = useRef(initial);
  const set = useCallback((next) => {
    ref.current = next;
    setValue(next);
  }, []);
  return [value, set, ref];
}

export default function ScoreView({ musicxml, original, onEvent, onSave, confidence, preload }) {
  const containerRef = useRef(null);
  const xmlDocRef = useRef(null);
  const toolkitRef = useRef(null);
  const selectedRef = useRef(null);
  // Deshacer/rehacer (patrón Command, ver editHistory.js).
  const historyRef = useRef(null);
  const [selection, setSelection] = useState(null);
  const [status, setStatus] = useState("Cargando Verovio…");
  // Copia del estado del historial para la barra de herramientas.
  const [historyState, setHistoryState] = useState({
    canUndo: false,
    canRedo: false,
    dirty: false,
  });
  const [saving, setSaving] = useState(false);
  // Compás deducido por el motor (no impreso) pendiente de confirmar, p. ej. "2/4".
  const [inferredTime, setInferredTime] = useState(null);
  // Figura, puntillos y alteración de la nota seleccionada (para marcar los botones).
  const [selectedInfo, setSelectedInfo] = useState(null);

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
  // Contenido de cada compás tal como lo leyó el OMR: los que cambien están corregidos.
  const originalSignaturesRef = useRef(new Map());
  // Avisos de cada compás (confianza del motor + duración), recalculados en cada dibujo.
  const doubtsRef = useRef(new Map());
  const [doubts, setDoubts] = useState(() => new Map());
  const doubtNumbers = useMemo(() => [...doubts.keys()], [doubts]);
  // Compás seleccionado (número de MusicXML), para "unir con el siguiente".
  const selectedMeasureRef = useRef(null);
  const [selectedMeasure, setSelectedMeasure] = useState(null);
  const nextDoubtRef = useRef(0);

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
  // Avisa de si hay cambios sin guardar (la pantalla lo usa antes de exportar).
  useEffect(() => {
    report({ type: "dirty", dirty: historyState.dirty });
  }, [historyState.dirty, report]);
  const canSave = typeof onSave === "function";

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

  /** Dibuja el XML actual y vuelve a marcar la selección. Devuelve el tiempo en ms. */
  const render = useCallback(() => {
    const started = performance.now();
    const toolkit = toolkitRef.current;
    const container = containerRef.current;
    toolkit.setOptions({
      scale: SCALE,
      pageWidth: Math.floor(((container.clientWidth || 360) - 8) * (100 / SCALE)),
      adjustPageHeight: true,
      breaks: "auto",
      svgHtml5: true,
    });
    toolkit.loadData(new XMLSerializer().serializeToString(xmlDocRef.current));
    let svg = "";
    for (let page = 1; page <= toolkit.getPageCount(); page++) svg += toolkit.renderToSVG(page);
    container.innerHTML = svg;
    const mapped = tagRenderedNotes(container, xmlDocRef.current);
    const xmlDoc = xmlDocRef.current;
    const original = originalSignaturesRef.current;
    const edited = new Set(
      [...measureSignatures(xmlDoc)]
        .filter(([number, signature]) => original.get(number) !== signature)
        .map(([number]) => number)
    );
    doubtsRef.current = combineDoubts(
      scoreMeasures(xmlDoc).map((measure) => measure.getAttribute("number")),
      engineDoubtsRef.current,
      measureLengthChecks(xmlDoc),
      edited
    );
    markDoubtfulMeasures(container, xmlDoc, doubtsRef.current);
    if (selectedRef.current) {
      container.querySelector(`[data-en="${selectedRef.current}"]`)?.classList.add("sel");
    }
    drawCursor();
    return { ms: Math.round(performance.now() - started), mapped };
  }, [drawCursor]);

  /** Tras cualquier cambio del documento: redibuja y actualiza la barra y el aviso de compás. */
  const afterChange = useCallback(() => {
    const result = render();
    const history = historyRef.current;
    setHistoryState({
      canUndo: history.canUndo,
      canRedo: history.canRedo,
      dirty: history.isDirty,
    });
    setInferredTime(findInferredTime(xmlDocRef.current));
    setDoubts(doubtsRef.current);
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
        const xmlDoc = parseScore(musicxml);
        xmlDocRef.current = xmlDoc;
        originalSignaturesRef.current = measureSignatures(xmlDoc);
        if (original) {
          try {
            originalSignaturesRef.current = measureSignatures(parseScore(original));
          } catch {
            // Si el original no se puede leer, la referencia es la versión abierta.
          }
        }
        historyRef.current = new EditHistory();
        selectedRef.current = null;
        cursorRef.current = null;
        setInputMode(false);
        setInsertMode(false);
        setSelection(null);
        setSelectedInfo(null);
        nextDoubtRef.current = 0;
        const { ms, mapped } = afterChange();
        const notes = xmlDoc.querySelectorAll("note").length;
        setStatus(`WASM ${loadMs} ms · render ${ms} ms · ${mapped}/${notes} notas`);
        report({ type: "ready", loadMs, renderMs: ms, notes, mapped, xmlChars: musicxml.length });
      })
      .catch((error) => {
        setStatus(`Error: ${error.message}`);
        report({ type: "error", message: String(error.message) });
      });
    return () => {
      cancelled = true;
    };
    // Solo se recarga si cambia el contenido del MusicXML (los strings se comparan por valor).
  }, [musicxml, original, afterChange, report, setInputMode, setInsertMode]);

  // Si la confianza llega o cambia después del MusicXML, se vuelve a dibujar para sombrear.
  useEffect(() => {
    engineDoubtsRef.current = engineDoubts;
    if (toolkitRef.current && xmlDocRef.current && historyRef.current) afterChange();
  }, [engineDoubts, afterChange]);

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

  /** Recuerda el compás seleccionado (y lo comunica para la imagen original). */
  const selectMeasure = useCallback(
    (number) => {
      selectedMeasureRef.current = number ?? null;
      setSelectedMeasure(number ?? null);
      if (number != null) report({ type: "measure", number });
    },
    [report]
  );

  /** Selecciona la nota `id` (o nada) y la describe. */
  const select = useCallback(
    (id, prefix) => {
      selectedRef.current = id;
      highlightSelected();
      setSelection(describeSelection(prefix));
      const note = selectedNote();
      if (note) selectMeasure(note.closest("measure")?.getAttribute("number"));
    },
    [describeSelection, highlightSelected, selectMeasure, selectedNote]
  );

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
      if (!apply(command)) return false;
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
  }, [drawCursor, setInputMode, setInsertMode, setPendingAlter]);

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
      editSelected(
        "duración",
        (note) => setDuration(note, type, dots),
        (note) => durationNeedsRescale(note, type, dots)
      );
    },
    [editSelected, inputModeRef, setInputDuration]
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
    if (note && !note.querySelector("pitch")) {
      setSelection("Los silencios no se borran: Ctrl+Supr lo quita con su tiempo.");
      return;
    }
    editSelected("borrar", deleteNote);
  }, [editSelected, selectedNote]);
  const removeNoteWithTime = useCallback(
    () => editSelected("quitar con su tiempo", removeWithTime),
    [editSelected]
  );

  // ------------------------------------------------------------ navegación

  /** ←→: el cursor (modo escritura) o la selección. */
  const move = useCallback(
    (direction) => {
      if (inputModeRef.current) {
        placeCursor(stepCursor(xmlDocRef.current, cursorRef.current, direction));
        return;
      }
      const note = selectedNote();
      const next = note && adjacentNote(note, direction);
      if (!next) return;
      select(next.getAttribute("id"));
      containerRef.current
        .querySelector(`[data-en="${selectedRef.current}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    [inputModeRef, placeCursor, select, selectedNote]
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
    const reasons = doubtsRef.current.get(number)?.reasons.join(" ");
    setSelection(`Compás ${number} unido con el siguiente.${reasons ? ` ${reasons}` : ""}`);
  }, [apply, highlightSelected]);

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

  // Qué hace cada acción de teclado (ver editorKeys.js). Las que necesitan una
  // nota seleccionada la piden con editSelected.
  const handlers = useMemo(
    () => ({
      undo,
      redo,
      toggleInput,
      toggleInsert,
      escape: () => (inputModeRef.current ? stopInput() : select(null)),
      pitch: transpose,
      octave: (direction) => transpose(12 * direction),
      diatonic,
      chordNote: moveInChord,
      move,
      measure: moveMeasure,
      delete: removeNote,
      deleteWithTime: removeNoteWithTime,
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
    }),
    [
      undo,
      redo,
      toggleInput,
      toggleInsert,
      inputModeRef,
      stopInput,
      select,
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

  /** Explicación de las dudas del compás `number` (o null si no tiene). */
  const doubtText = (number) => doubts.get(number)?.reasons.join(" ") || null;

  const handleTap = (event) => {
    const el = findTappedNote(containerRef.current, event);
    const measureEl = (el || event.target).closest?.("g.measure");
    const doubt = measureEl ? doubtText(measureEl.dataset.number) : null;
    if (measureEl?.dataset.number) selectMeasure(measureEl.dataset.number);
    if (inputModeRef.current) {
      // En modo escritura, tocar mueve el cursor.
      const note = el && findNote(xmlDocRef.current, el.dataset.en);
      const target = note
        ? cursorAt(note)
        : measureEl && cursorAtMeasure(xmlDocRef.current, 0, Number(measureEl.dataset.index));
      placeCursor(target);
      return;
    }
    if (!el) {
      if (doubt) setSelection(`Compás ${measureEl.dataset.number}: ${doubt}`);
      return;
    }
    select(el.dataset.en);
    if (doubt) setSelection(`${describeSelection()} · ${doubt}`);
    report({ type: "select", id: el.dataset.en });
  };

  /** Lleva al siguiente compás dudoso y explica por qué lo es. */
  const handleNextDoubt = () => {
    if (!doubtNumbers.length) return;
    const number = doubtNumbers[nextDoubtRef.current % doubtNumbers.length];
    nextDoubtRef.current += 1;
    containerRef.current
      .querySelector(`g.measure[data-number="${number}"]`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
    setSelection(`Compás ${number}: ${doubtText(number)}`);
    selectMeasure(number);
  };

  /** Confirma (o corrige) el compás que dedujo el motor: queda escrito en la partitura. */
  const handleConfirmTime = (value) => {
    const time = firstTime(xmlDocRef.current);
    if (!time) return;
    if (apply(editElement(time, (el) => setTime(el, value), "compás"))) {
      setSelection(`Compás fijado en ${value}.`);
    }
  };

  const handleSave = async () => {
    if (!xmlDocRef.current || saving) return;
    setSaving(true);
    try {
      const result = await onSaveRef.current?.(serializeScore(xmlDocRef.current));
      if (result?.ok) {
        historyRef.current.markSaved();
        setHistoryState((previous) => ({ ...previous, dirty: false }));
      }
      setSelection(result?.message || null);
    } catch (error) {
      setSelection(`Error al guardar: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const { canUndo, canRedo, dirty } = historyState;
  // Lo que marcan los botones: en modo escritura, la figura y la alteración con las
  // que se va a escribir; si no, las de la nota seleccionada.
  const shown = inputMode
    ? { ...inputDuration, alter: pendingAlter }
    : (selectedInfo ?? { type: null, dots: 0, alter: null });
  const enabled = inputMode || !!selectedInfo;
  const disabledStyle = (on) => ({ ...styles.button, opacity: on ? 1 : 0.4 });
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

  return (
    <div style={styles.root}>
      <style>
        {`.sel, .sel * { fill: ${SELECTION_COLOR} !important; stroke: ${SELECTION_COLOR} !important; }` +
          ".input-cursor { pointer-events: none; }"}
      </style>
      <div style={styles.toolbar}>
        <button
          style={disabledStyle(canUndo)}
          disabled={!canUndo}
          onClick={undo}
          title="Deshacer (Ctrl+Z)"
        >
          ↶
        </button>
        <button
          style={disabledStyle(canRedo)}
          disabled={!canRedo}
          onClick={redo}
          title="Rehacer (Ctrl+Mayús+Z)"
        >
          ↷
        </button>
        {doubtNumbers.length > 0 && (
          <button
            style={{ ...styles.button, ...styles.doubts }}
            onClick={handleNextDoubt}
            title="Siguiente compás dudoso"
          >
            ⚠ {doubtNumbers.length}
          </button>
        )}
        <span style={styles.info}>{selection || status}</span>
        {canSave && (
          <button
            style={{ ...styles.button, ...styles.save, opacity: dirty && !saving ? 1 : 0.5 }}
            disabled={!dirty || saving}
            onClick={handleSave}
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
      <div ref={containerRef} style={styles.score} onClick={handleTap} />
    </div>
  );
}

// Colores del rediseño (screens/styles/theme.js). Este componente es web (DOM
// component en nativo) y no usa StyleSheet, así que se repiten aquí.
const SELECTION_COLOR = "#6D4AF0";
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
};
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
    gap: 8,
    padding: "8px 12px",
    background: "#fff",
    borderBottom: `1px solid ${UI.border}`,
    position: "sticky",
    top: 0,
  },
  button: { ...baseButton, minWidth: 44, minHeight: 44, fontSize: 18 },
  info: { fontSize: 13, flex: 1, color: UI.muted },
  save: {
    fontSize: 15,
    fontWeight: 600,
    padding: "0 16px",
    background: UI.primary,
    color: "#fff",
    border: `1px solid ${UI.primary}`,
  },
  doubts: {
    fontSize: 15,
    fontWeight: 600,
    background: UI.warnBg,
    color: UI.warnText,
    border: `1px solid ${UI.warnBorder}`,
  },
  palette: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    padding: "6px 12px 8px",
    background: UI.bg,
    borderBottom: `1px solid ${UI.border}`,
  },
  paletteButton: {
    ...baseButton,
    border: "1px solid transparent",
    background: "transparent",
    minWidth: 40,
    minHeight: 40,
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
  separator: { width: 1, alignSelf: "stretch", background: UI.borderStrong, margin: "4px 6px" },
  inputBar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    padding: "6px 12px",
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
  score: { flex: 1, overflow: "auto", background: "#fff" },
};
