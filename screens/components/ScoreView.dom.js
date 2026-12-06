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

import { measureDoubts } from "./scoreConfidence";

const SCALE = 40;
const TAP_RADIUS_PX = 24;
const DOUBT_COLORS = { bar: "rgba(255, 140, 0, 0.28)", symbols: "rgba(255, 210, 0, 0.25)" };
// Indicaciones de compás más habituales, para corregir la que deduce el motor.
const COMMON_TIMES = ["2/4", "3/4", "4/4", "2/2", "3/8", "6/8"];
const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const PITCH_NAMES = [
  ["C", 0],
  ["C", 1],
  ["D", 0],
  ["E", -1],
  ["E", 0],
  ["F", 0],
  ["F", 1],
  ["G", 0],
  ["G", 1],
  ["A", 0],
  ["B", -1],
  ["B", 0],
];

let toolkitPromise = null;

/** Carga el módulo WASM una sola vez por WebView/página. */
function getToolkit() {
  if (!toolkitPromise) {
    toolkitPromise = createVerovioModule().then((module) => new VerovioToolkit(module));
  }
  return toolkitPromise;
}

/** Sube o baja `delta` semitonos una <note> del MusicXML. Devuelve false si es un silencio. */
function transposeNote(noteEl, delta) {
  const pitch = noteEl.querySelector("pitch");
  if (!pitch) return false;
  const stepEl = pitch.querySelector("step");
  const octaveEl = pitch.querySelector("octave");
  let alterEl = pitch.querySelector("alter");
  const midi =
    (Number(octaveEl.textContent) + 1) * 12 +
    SEMITONES[stepEl.textContent] +
    Number(alterEl?.textContent || 0) +
    delta;
  const [step, alter] = PITCH_NAMES[((midi % 12) + 12) % 12];
  stepEl.textContent = step;
  octaveEl.textContent = String(Math.floor(midi / 12) - 1);
  if (alter) {
    if (!alterEl) {
      alterEl = noteEl.ownerDocument.createElement("alter");
      pitch.insertBefore(alterEl, octaveEl);
    }
    alterEl.textContent = String(alter);
  } else if (alterEl) {
    alterEl.remove();
  }
  noteEl.querySelector("accidental")?.remove();
  return true;
}

/** MusicXML del documento sin los ids internos que el editor añade a cada <note>. */
function serializeWithoutIds(xmlDoc) {
  const copy = xmlDoc.cloneNode(true);
  copy.querySelectorAll("note[id^='en']").forEach((note) => note.removeAttribute("id"));
  return new XMLSerializer().serializeToString(copy);
}

/** Compases del MusicXML (primera parte), en el mismo orden que los dibuja Verovio. */
const xmlMeasures = (xmlDoc) => [
  ...xmlDoc.querySelector("part").querySelectorAll(":scope > measure"),
];

/**
 * Sombrea los compases dudosos (rectángulo detrás del compás) y anota en cada
 * <g class="measure"> su número de MusicXML (data-number) para buscarlo al tocar.
 */
function markDoubtfulMeasures(container, xmlDoc, doubts) {
  const measures = xmlMeasures(xmlDoc);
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

/** Indicación de compás que el motor dedujo pero que no está impresa ("2/4"), o null. */
function findInferredTime(xmlDoc) {
  const time = xmlDoc.querySelector("time");
  if (time?.getAttribute("print-object") !== "no") return null;
  return `${time.querySelector("beats")?.textContent}/${time.querySelector("beat-type")?.textContent}`;
}

/** Fija la primera indicación de compás a `value` ("3/4") y la hace visible. */
function setFirstTime(xmlDoc, value) {
  const time = xmlDoc.querySelector("time");
  if (!time) return;
  const [beats, beatType] = value.split("/");
  time.querySelector("beats").textContent = beats;
  time.querySelector("beat-type").textContent = beatType;
  time.removeAttribute("print-object");
}

/** Texto corto de una <note>: compás, altura y figura. */
function describeNote(noteEl) {
  const measure = noteEl.closest("measure")?.getAttribute("number");
  const pitch = noteEl.querySelector("pitch");
  const accidental = { 1: "♯", "-1": "♭" }[pitch?.querySelector("alter")?.textContent] || "";
  const name = pitch
    ? `${pitch.querySelector("step").textContent}${accidental}${pitch.querySelector("octave").textContent}`
    : "silencio";
  return `compás ${measure} · ${name} · ${noteEl.querySelector("type")?.textContent || ""}`;
}

/**
 * Verovio no conserva los ids del MusicXML: se emparejan las notas dibujadas con
 * las <note> por compás, capa (voz) y orden, y se marca cada grupo con data-en.
 */
function tagRenderedNotes(container, xmlDoc) {
  const xmlMeasures = [...xmlDoc.querySelector("part").querySelectorAll(":scope > measure")];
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
  const [selection, setSelection] = useState(null);
  const [status, setStatus] = useState("Cargando Verovio…");
  // Cambios sin guardar y guardado en curso.
  const [dirty, setDirty] = useState(false);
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
        const xmlDoc = new DOMParser().parseFromString(musicxml, "application/xml");
        xmlDoc.querySelectorAll("note").forEach((note, i) => note.setAttribute("id", `en${i}`));
        xmlDocRef.current = xmlDoc;
        selectedRef.current = null;
        setSelection(null);
        setDirty(false);
        setInferredTime(findInferredTime(xmlDoc));
        nextDoubtRef.current = 0;
        const { ms, mapped } = render();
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
  }, [musicxml, render, report]);

  // Si la confianza llega o cambia después del MusicXML, se vuelve a dibujar para sombrear.
  useEffect(() => {
    doubtsRef.current = doubts;
    if (toolkitRef.current && xmlDocRef.current) render();
  }, [doubts, render]);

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
    const text = describeNote(xmlDocRef.current.querySelector(`note[id="${el.dataset.en}"]`));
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
    setFirstTime(xmlDocRef.current, value);
    setInferredTime(null);
    render();
    setDirty(true);
    setSelection(`Compás fijado en ${value}.`);
  };

  const handleTranspose = (delta) => {
    const id = selectedRef.current;
    const note = id && xmlDocRef.current.querySelector(`note[id="${id}"]`);
    if (!note || !transposeNote(note, delta)) return;
    const { ms } = render();
    setDirty(true);
    const text = describeNote(note);
    setSelection(`${text} · ${ms} ms`);
    report({ type: "edit", id, text, renderMs: ms });
  };

  const handleSave = async () => {
    if (!xmlDocRef.current || saving) return;
    setSaving(true);
    try {
      const result = await onSaveRef.current?.(serializeWithoutIds(xmlDocRef.current));
      if (result?.ok) setDirty(false);
      setSelection(result?.message || null);
    } catch (error) {
      setSelection(`Error al guardar: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={styles.root}>
      <style>{".sel, .sel * { fill: #d00 !important; stroke: #d00 !important; }"}</style>
      <div style={styles.toolbar}>
        <button style={styles.button} onClick={() => handleTranspose(1)}>
          ▲
        </button>
        <button style={styles.button} onClick={() => handleTranspose(-1)}>
          ▼
        </button>
        {doubtNumbers.length > 0 && (
          <button style={{ ...styles.button, ...styles.doubts }} onClick={handleNextDoubt}>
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
