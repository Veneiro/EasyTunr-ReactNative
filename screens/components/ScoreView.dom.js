"use dom";

/**
 * Visor/editor de partituras con Verovio (componente web compartido).
 *
 * En web se ejecuta como un componente React normal; en Android/iOS, Expo lo
 * monta dentro de un WebView (DOM component). La fuente de verdad es el DOM del
 * MusicXML: Verovio solo dibuja, y cada edición modifica el XML y vuelve a dibujar.
 *
 * Props:
 * - musicxml: texto MusicXML a mostrar.
 * - onEvent: acción nativa (asíncrona) que recibe métricas, la nota seleccionada y
 *   el compás seleccionado (`{ type: "measure", number }`, para la imagen original).
 * - onSave: acción nativa (asíncrona) que recibe el MusicXML editado y devuelve
 *   `{ ok, message }`. Sin ella no se muestra el botón de guardar.
 * - confidence: confianza por compás del motor OMR (opcional, ver scoreConfidence.js):
 *   los compases dudosos se sombrean y se explican al tocarlos.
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
import { combineDoubts, measureDoubts } from "./scoreConfidence";
import {
  adjacentNote,
  deleteNote,
  describeNote,
  durationNeedsRescale,
  findInferredTime,
  findNote,
  firstTime,
  insertNoteAfter,
  measureLengthChecks,
  mergeMeasureWithNext,
  parseScore,
  scoreMeasures,
  serializeScore,
  setAlter,
  setDuration,
  setStep,
  setTime,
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
// Botones de figura: etiqueta (fracción de redonda) y nombre.
const DURATION_BUTTONS = [
  ["whole", "1", "Redonda (7)"],
  ["half", "1/2", "Blanca (6)"],
  ["quarter", "1/4", "Negra (5)"],
  ["eighth", "1/8", "Corchea (4)"],
  ["16th", "1/16", "Semicorchea (3)"],
  ["32nd", "1/32", "Fusa (2)"],
];
// Teclas de figura, como en MuseScore.
const DURATION_KEYS = { 2: "32nd", 3: "16th", 4: "eighth", 5: "quarter", 6: "half", 7: "whole" };
const ACCIDENTAL_BUTTONS = [
  [-1, "♭", "Bemol (-)"],
  [0, "♮", "Becuadro (=)"],
  [1, "♯", "Sostenido (+)"],
];

let toolkitPromise = null;

/** Carga el módulo WASM una sola vez por WebView/página. */
function getToolkit() {
  if (!toolkitPromise) {
    toolkitPromise = createVerovioModule().then((module) => new VerovioToolkit(module));
  }
  return toolkitPromise;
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
    const doubt = doubts.get(number);
    if (!doubt) return;
    const box = measureEl.getBBox();
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("class", "doubt");
    rect.setAttribute("x", box.x);
    rect.setAttribute("y", box.y);
    rect.setAttribute("width", box.width);
    rect.setAttribute("height", box.height);
    rect.setAttribute("fill", DOUBT_COLORS[doubt.level]);
    measureEl.insertBefore(rect, measureEl.firstChild);
  });
}

/**
 * Verovio no conserva los ids del MusicXML: se emparejan las notas dibujadas con
 * las <note> por compás, capa (voz) y orden, y se marca cada grupo con data-en.
 */
function tagRenderedNotes(container, xmlDoc) {
  const xmlMeasures = scoreMeasures(xmlDoc);
  let mapped = 0;
  container.querySelectorAll("g.measure").forEach((measureEl, index) => {
    const byVoice = {};
    xmlMeasures[index]?.querySelectorAll("note").forEach((note) => {
      const voice = note.querySelector("voice")?.textContent || "1";
      (byVoice[voice] ||= []).push(note);
    });
    const voices = Object.keys(byVoice).sort();
    measureEl.querySelectorAll("g.layer").forEach((layer, layerIndex) => {
      layer.querySelectorAll("g.note, g.rest, g.mRest").forEach((el, i) => {
        const note = byVoice[voices[layerIndex]]?.[i];
        if (note) {
          el.dataset.en = note.getAttribute("id");
          mapped++;
        }
      });
    });
  });
  return mapped;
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

export default function ScoreView({ musicxml, onEvent, onSave, confidence, preload }) {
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

  // En nativo `confidence` llega como un objeto nuevo en cada render (cruza el puente):
  // se compara por contenido para no recalcular ni redibujar sin motivo.
  const confidenceKey = JSON.stringify(confidence ?? null);
  const engineDoubts = useMemo(() => measureDoubts(JSON.parse(confidenceKey)), [confidenceKey]);
  const engineDoubtsRef = useRef(engineDoubts);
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
  const canSave = typeof onSave === "function";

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
    doubtsRef.current = combineDoubts(
      scoreMeasures(xmlDoc).map((measure) => measure.getAttribute("number")),
      engineDoubtsRef.current,
      measureLengthChecks(xmlDoc)
    );
    markDoubtfulMeasures(container, xmlDoc, doubtsRef.current);
    if (selectedRef.current) {
      container.querySelector(`[data-en="${selectedRef.current}"]`)?.classList.add("sel");
    }
    return { ms: Math.round(performance.now() - started), mapped };
  }, []);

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
        historyRef.current = new EditHistory();
        selectedRef.current = null;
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
  }, [musicxml, afterChange, report]);

  // Si la confianza llega o cambia después del MusicXML, se vuelve a dibujar para sombrear.
  useEffect(() => {
    engineDoubtsRef.current = engineDoubts;
    if (toolkitRef.current && xmlDocRef.current && historyRef.current) afterChange();
  }, [engineDoubts, afterChange]);

  /** Describe la nota seleccionada (si sigue existiendo) con un prefijo opcional. */
  const describeSelection = useCallback((prefix) => {
    const note = findNote(xmlDocRef.current, selectedRef.current);
    const text = note ? describeNote(note) : null;
    return [prefix, text].filter(Boolean).join(" · ") || null;
  }, []);

  /** Marca en el dibujo la nota seleccionada y avisa de qué figura y alteración tiene. */
  const highlightSelected = useCallback(() => {
    const container = containerRef.current;
    container.querySelectorAll(".sel").forEach((el) => el.classList.remove("sel"));
    const note = findNote(xmlDocRef.current, selectedRef.current);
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
  }, []);

  /** Selecciona la nota `id` (o nada) y la describe. */
  /** Recuerda el compás seleccionado (y lo comunica para la imagen original). */
  const selectMeasure = useCallback(
    (number) => {
      selectedMeasureRef.current = number ?? null;
      setSelectedMeasure(number ?? null);
      if (number != null) report({ type: "measure", number });
    },
    [report]
  );

  const select = useCallback(
    (id, prefix) => {
      selectedRef.current = id;
      highlightSelected();
      setSelection(describeSelection(prefix));
      const note = findNote(xmlDocRef.current, selectedRef.current);
      if (note) selectMeasure(note.closest("measure")?.getAttribute("number"));
    },
    [describeSelection, highlightSelected, selectMeasure]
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
   * parte entera si `wholePart(note)` (cuando cambian las divisiones).
   * Si `mutate` devuelve un id (o null), pasa a ser la nota seleccionada.
   */
  const editSelected = useCallback(
    (label, mutate, wholePart = () => false) => {
      const note = findNote(xmlDocRef.current, selectedRef.current);
      if (!note) {
        setSelection("Selecciona primero una nota o un silencio.");
        return;
      }
      const target = wholePart(note) ? note.closest("part") : note.closest("measure");
      const command = editElement(target, () => mutate(note), label);
      if (!apply(command)) return;
      const result = command.result;
      select(typeof result === "string" || result === null ? result : selectedRef.current);
    },
    [apply, select]
  );

  const transpose = useCallback(
    (delta) =>
      editSelected("altura", (note) =>
        // Un silencio pasa a ser una nota (con el nombre de la anterior).
        note.querySelector("pitch") ? transposeNote(note, delta) : setStep(note)
      ),
    [editSelected]
  );
  const changeStep = useCallback(
    (step) => editSelected("nota", (note) => setStep(note, step)),
    [editSelected]
  );
  const changeAlter = useCallback(
    (alter) => editSelected("alteración", (note) => setAlter(note, alter)),
    [editSelected]
  );
  const changeDuration = useCallback(
    (type, dots) =>
      editSelected(
        "duración",
        (note) => setDuration(note, type ?? note.querySelector("type")?.textContent, dots ?? 0),
        (note) => durationNeedsRescale(note, type ?? "quarter", dots ?? 0)
      ),
    [editSelected]
  );
  const toggleDot = useCallback(() => {
    const note = findNote(xmlDocRef.current, selectedRef.current);
    const type = note?.querySelector("type")?.textContent;
    if (!type) return;
    changeDuration(type, note.querySelectorAll(":scope > dot").length ? 0 : 1);
  }, [changeDuration]);
  const removeNote = useCallback(() => editSelected("borrar", deleteNote), [editSelected]);
  const insertNote = useCallback(
    () => editSelected("insertar", (note) => insertNoteAfter(note).getAttribute("id")),
    [editSelected]
  );
  const moveSelection = useCallback(
    (direction) => {
      const note = findNote(xmlDocRef.current, selectedRef.current);
      const next = note && adjacentNote(note, direction);
      if (!next) return;
      select(next.getAttribute("id"));
      containerRef.current
        .querySelector(`[data-en="${selectedRef.current}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    [select]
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

  // Teclado (web y teclados físicos), con atajos parecidos a los de MuseScore.
  useEffect(() => {
    const handleKey = (event) => {
      if (event.target?.closest?.("input, textarea, [contenteditable]")) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      let handled = true;
      if (mod && key === "z") {
        if (event.shiftKey) redo();
        else undo();
      } else if (mod && key === "y") {
        redo();
      } else if (!mod && key === "j" && selectedMeasureRef.current) {
        mergeMeasure();
      } else if (mod || !selectedRef.current) {
        handled = false;
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const step = event.shiftKey ? 12 : 1;
        transpose(event.key === "ArrowUp" ? step : -step);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        moveSelection(event.key === "ArrowRight" ? 1 : -1);
      } else if (/^[a-g]$/.test(key)) {
        changeStep(key.toUpperCase());
      } else if (DURATION_KEYS[event.key]) {
        changeDuration(DURATION_KEYS[event.key]);
      } else if (event.key === ".") {
        toggleDot();
      } else if (event.key === "+" || event.key === "#") {
        changeAlter(1);
      } else if (event.key === "-") {
        changeAlter(-1);
      } else if (event.key === "=") {
        changeAlter(0);
      } else if (event.key === "Delete" || event.key === "Backspace") {
        removeNote();
      } else if (event.key === "Insert" || key === "i") {
        insertNote();
      } else {
        handled = false;
      }
      if (handled) event.preventDefault();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [
    undo,
    redo,
    transpose,
    moveSelection,
    changeStep,
    changeDuration,
    toggleDot,
    changeAlter,
    removeNote,
    insertNote,
    mergeMeasure,
  ]);

  /** Explicación de las dudas del compás `number` (o null si no tiene). */
  const doubtText = (number) => doubts.get(number)?.reasons.join(" ") || null;

  const handleTap = (event) => {
    const el = findTappedNote(containerRef.current, event);
    const measureEl = (el || event.target).closest?.("g.measure");
    const doubt = measureEl ? doubtText(measureEl.dataset.number) : null;
    if (measureEl?.dataset.number) selectMeasure(measureEl.dataset.number);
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
  const disabledStyle = (enabled) => ({ ...styles.button, opacity: enabled ? 1 : 0.4 });
  const paletteStyle = (active) => ({
    ...styles.paletteButton,
    ...(active ? styles.paletteActive : null),
    opacity: selectedInfo ? 1 : 0.4,
  });

  return (
    <div style={styles.root}>
      <style>{".sel, .sel * { fill: #d00 !important; stroke: #d00 !important; }"}</style>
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
          title="Rehacer (Ctrl+Y)"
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
        {DURATION_BUTTONS.map(([type, label, title]) => (
          <button
            key={type}
            style={paletteStyle(selectedInfo?.type === type)}
            disabled={!selectedInfo}
            onClick={() => changeDuration(type, selectedInfo?.dots)}
            title={title}
          >
            {label}
          </button>
        ))}
        <button
          style={paletteStyle(selectedInfo?.dots > 0)}
          disabled={!selectedInfo}
          onClick={toggleDot}
          title="Puntillo (.)"
        >
          ·
        </button>
        <span style={styles.separator} />
        {ACCIDENTAL_BUTTONS.map(([alter, label, title]) => (
          <button
            key={alter}
            style={paletteStyle(selectedInfo?.alter === alter)}
            disabled={selectedInfo?.alter == null}
            onClick={() => changeAlter(alter)}
            title={title}
          >
            {label}
          </button>
        ))}
        <span style={styles.separator} />
        <button
          style={paletteStyle(false)}
          disabled={!selectedInfo}
          onClick={() => transpose(1)}
          title="Subir un semitono (↑; Mayús+↑ una octava). En un silencio, lo convierte en nota."
        >
          ▲
        </button>
        <button
          style={paletteStyle(false)}
          disabled={!selectedInfo}
          onClick={() => transpose(-1)}
          title="Bajar un semitono (↓; Mayús+↓ una octava)"
        >
          ▼
        </button>
        <span style={styles.separator} />
        <button
          style={paletteStyle(false)}
          disabled={!selectedInfo}
          onClick={insertNote}
          title="Insertar una nota igual detrás (I)"
        >
          + nota
        </button>
        <button
          style={paletteStyle(false)}
          disabled={!selectedInfo}
          onClick={removeNote}
          title="Borrar: una nota pasa a silencio; un silencio se quita (Supr)"
        >
          Borrar
        </button>
        <span style={styles.separator} />
        <button
          style={{ ...styles.paletteButton, opacity: selectedMeasure ? 1 : 0.4 }}
          disabled={!selectedMeasure}
          onClick={mergeMeasure}
          title="Unir el compás seleccionado con el siguiente: quita una barra que sobra (J)"
        >
          Unir compás
        </button>
      </div>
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

const styles = {
  root: { display: "flex", flexDirection: "column", height: "100%", fontFamily: "system-ui" },
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: 8,
    background: "#f3f3f3",
    position: "sticky",
    top: 0,
  },
  button: { minWidth: 44, minHeight: 44, fontSize: 18 },
  info: { fontSize: 13, flex: 1 },
  save: { fontSize: 15, padding: "0 12px" },
  doubts: { fontSize: 15, background: "#ffe1b3" },
  palette: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    padding: "4px 8px 8px",
    background: "#f3f3f3",
    borderBottom: "1px solid #ddd",
  },
  paletteButton: { minWidth: 40, minHeight: 40, fontSize: 15, padding: "0 6px" },
  paletteActive: { background: "#d9ccff", border: "2px solid #5e3cd6", fontWeight: "bold" },
  separator: { width: 1, alignSelf: "stretch", background: "#ccc", margin: "0 4px" },
  banner: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    padding: 8,
    background: "#fff4d6",
    borderBottom: "1px solid #f0d58c",
  },
  bannerText: { fontSize: 13, flexBasis: "100%" },
  chip: { minWidth: 52, minHeight: 40, fontSize: 15 },
  chipActive: { fontWeight: "bold", border: "2px solid #c77700" },
  score: { flex: 1, overflow: "auto", background: "#fff" },
};
