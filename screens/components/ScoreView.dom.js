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
import { measureDoubts } from "./scoreConfidence";
import {
  describeNote,
  findInferredTime,
  findNote,
  firstTime,
  parseScore,
  scoreMeasures,
  serializeScore,
  setTime,
  transposeNote,
} from "./scoreModel";

const SCALE = 40;
const TAP_RADIUS_PX = 24;
const DOUBT_COLORS = { bar: "rgba(255, 140, 0, 0.28)", symbols: "rgba(255, 210, 0, 0.25)" };
// Indicaciones de compás más habituales, para corregir la que deduce el motor.
const COMMON_TIMES = ["2/4", "3/4", "4/4", "2/2", "3/8", "6/8"];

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

  // En nativo `confidence` llega como un objeto nuevo en cada render (cruza el puente):
  // se compara por contenido para no recalcular ni redibujar sin motivo.
  const confidenceKey = JSON.stringify(confidence ?? null);
  const doubts = useMemo(() => measureDoubts(JSON.parse(confidenceKey)), [confidenceKey]);
  const doubtsRef = useRef(doubts);
  const doubtNumbers = useMemo(() => [...doubts.keys()], [doubts]);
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
    markDoubtfulMeasures(container, xmlDocRef.current, doubtsRef.current);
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
    doubtsRef.current = doubts;
    if (toolkitRef.current && xmlDocRef.current) render();
  }, [doubts, render]);

  /** Describe la nota seleccionada (si sigue existiendo) con un prefijo opcional. */
  const describeSelection = useCallback((prefix) => {
    const note = findNote(xmlDocRef.current, selectedRef.current);
    const text = note ? describeNote(note) : null;
    return [prefix, text].filter(Boolean).join(" · ") || null;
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

  const transpose = useCallback(
    (delta) => {
      const note = findNote(xmlDocRef.current, selectedRef.current);
      if (!note) return;
      const command = editElement(note, (el) => transposeNote(el, delta), "altura");
      if (apply(command)) setSelection(describeSelection());
    },
    [apply, describeSelection]
  );

  const undo = useCallback(() => {
    const command = historyRef.current?.undo();
    if (!command) return;
    afterChange();
    setSelection(describeSelection(`Deshecho: ${command.label}`));
  }, [afterChange, describeSelection]);

  const redo = useCallback(() => {
    const command = historyRef.current?.redo();
    if (!command) return;
    afterChange();
    setSelection(describeSelection(`Rehecho: ${command.label}`));
  }, [afterChange, describeSelection]);

  // Teclado (web y teclados físicos): Ctrl+Z / Ctrl+Y (o Ctrl+Mayús+Z), ↑↓ semitono, Mayús+↑↓ octava.
  useEffect(() => {
    const handleKey = (event) => {
      if (event.target?.closest?.("input, textarea, [contenteditable]")) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (mod && key === "y") {
        event.preventDefault();
        redo();
      } else if (
        !mod &&
        (event.key === "ArrowUp" || event.key === "ArrowDown") &&
        selectedRef.current
      ) {
        event.preventDefault();
        const step = event.shiftKey ? 12 : 1;
        transpose(event.key === "ArrowUp" ? step : -step);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [undo, redo, transpose]);

  /** Explicación de las dudas del compás `number` (o null si no tiene). */
  const doubtText = (number) => doubts.get(number)?.reasons.join(" ") || null;

  const handleTap = (event) => {
    const container = containerRef.current;
    const el = findTappedNote(container, event);
    const measureEl = (el || event.target).closest?.("g.measure");
    const doubt = measureEl ? doubtText(measureEl.dataset.number) : null;
    if (measureEl?.dataset.number) report({ type: "measure", number: measureEl.dataset.number });
    if (!el) {
      if (doubt) setSelection(`Compás ${measureEl.dataset.number}: ${doubt}`);
      return;
    }
    container.querySelectorAll(".sel").forEach((n) => n.classList.remove("sel"));
    el.classList.add("sel");
    selectedRef.current = el.dataset.en;
    const text = describeSelection();
    setSelection(doubt ? `${text} · ${doubt}` : text);
    report({ type: "select", id: el.dataset.en, text });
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
    report({ type: "measure", number });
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
        <button style={styles.button} onClick={() => transpose(1)} title="Subir un semitono (↑)">
          ▲
        </button>
        <button style={styles.button} onClick={() => transpose(-1)} title="Bajar un semitono (↓)">
          ▼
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
