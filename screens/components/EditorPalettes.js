/**
 * Paletas del editor, como las de MuseScore 4 (F9): todo lo que no es escribir
 * notas (grupos irregulares, dinámicas, articulaciones, ornamentos y adornos,
 * barras de unión, textos y tempo, barras de compás, repeticiones, claves,
 * armaduras, compás y compases enteros, con copiar y pegar). Arriba, «En la selección» enseña las marcas que ya tienen
 * la nota y el compás seleccionados para quitarlas o cambiarlas.
 *
 * Es solo interfaz: lo que hace cada botón lo decide el editor (ScoreView) con
 * las funciones de scoreMarks.js. Componente web (va dentro del DOM component).
 *
 * Props:
 * - target: lo seleccionado (`{ note, measure, noteMarks, measureMarks, fifths,
 *   clef, time, barline }`, ver ScoreView).
 * - onNote(kind, value), onMeasure(kind, value), onMark(scope, key, action).
 * - clipboard: número del compás copiado (para «Pegar»), o null.
 * - reread / onReread: releer las notas al cambiar clave o armadura.
 * - onClose, style.
 */
import React, { useState } from "react";

import { CloseIcon } from "./editorIcons";
import {
  ARTICULATIONS,
  BARLINES,
  CLEFS,
  DYNAMICS,
  JUMPS,
  KEYS,
  ORNAMENTS,
  TEMPO_UNITS,
  TEXTS,
} from "./scoreMarks";
import { TUPLETS } from "./scoreTuplets";

const TIMES = ["2/4", "3/4", "4/4", "2/2", "3/8", "6/8", "9/8", "12/8"];
// Signo corto de cada articulación (caracteres que tienen todas las fuentes).
const ARTICULATION_SIGNS = {
  staccato: "•",
  staccatissimo: "▾",
  tenuto: "–",
  accent: ">",
  "strong-accent": "^",
  "breath-mark": "’",
  caesura: "//",
};
const ORNAMENT_SIGNS = {
  "trill-mark": "tr",
  mordent: "∿",
  "inverted-mordent": "∾",
  turn: "∽",
  "inverted-turn": "∼",
  tremolo: "⫽",
};
const ACTION_LABELS = { invert: "Invertir", extend: "Alargar", ungroup: "Separar" };
const ACTION_TITLES = {
  ungroup: "Las notas se quedan, con su duración normal (el OMR vio un grupo que no había)",
};
// Agrupar notas ya escritas (el error típico del OMR): cuántas.
const GROUP_SIZES = [3, 5, 6, 7];
const BEAM_MODES = [
  ["auto", "Automática", "Une por partes del compás, como al escribir"],
  ["start", "Empezar grupo", "Corta la barra a la izquierda de la nota"],
  ["join", "Unir a la anterior", "Une la nota al grupo de la nota anterior"],
  ["none", "Sin barra", "La nota va suelta, con su corchete"],
];

/** Sección plegable de la paleta. */
function Section({ title, hint, open, onToggle, children }) {
  return (
    <section style={styles.section}>
      <button style={styles.sectionHeader} onClick={onToggle} aria-expanded={open}>
        <span style={styles.chevron}>{open ? "▾" : "▸"}</span>
        <span style={styles.sectionTitle}>{title}</span>
        {hint && <span style={styles.sectionHint}>{hint}</span>}
      </button>
      {open && <div style={styles.grid}>{children}</div>}
    </section>
  );
}

/** Botón de la paleta (`active`: lo que ya tiene la selección). */
function Cell({ label, title, onClick, disabled, active, wide, children }) {
  return (
    <button
      style={{
        ...styles.cell,
        ...(wide ? styles.cellWide : null),
        ...(active ? styles.cellActive : null),
        opacity: disabled ? 0.4 : 1,
      }}
      disabled={disabled}
      onClick={onClick}
      type={onClick ? "button" : "submit"}
      title={title || label}
      aria-pressed={active || undefined}
    >
      {children ?? label}
    </button>
  );
}

/** Marca de la selección con su ✕ y sus acciones extra. */
function MarkChip({ mark, onAction }) {
  return (
    <span style={styles.mark}>
      <span style={styles.markLabel}>{mark.label}</span>
      {(mark.actions || []).map((action) => (
        <button
          key={action}
          style={styles.markAction}
          onClick={() => onAction(action)}
          title={ACTION_TITLES[action]}
        >
          {ACTION_LABELS[action]}
        </button>
      ))}
      <button
        style={styles.markRemove}
        onClick={() => onAction("remove")}
        title="Quitar"
        aria-label={`Quitar ${mark.label}`}
      >
        <CloseIcon size={14} />
      </button>
    </span>
  );
}

export default function EditorPalettes({
  target,
  onNote,
  onMeasure,
  onMark,
  clipboard,
  reread,
  onReread,
  onClose,
  style,
}) {
  // Secciones abiertas (las más usadas para corregir un OMR, abiertas de inicio).
  const [open, setOpen] = useState({
    selection: true,
    dynamics: true,
    tuplets: true,
    articulations: false,
    ornaments: false,
    beams: false,
    text: false,
    barlines: true,
    repeats: false,
    clefs: false,
    keys: false,
    times: false,
    measures: true,
  });
  const toggle = (name) => setOpen((previous) => ({ ...previous, [name]: !previous[name] }));
  const hasNote = !!target.note;
  const hasMeasure = target.measure != null;
  const needNote = hasNote ? null : "Selecciona una nota";
  const needMeasure = hasMeasure ? null : "Selecciona un compás";
  const marks = [
    ...target.noteMarks.map((mark) => ({ ...mark, scope: "note" })),
    ...target.measureMarks.map((mark) => ({ ...mark, scope: "measure" })),
  ];
  const measureLabel = hasMeasure ? `compás ${target.measure}` : null;
  const needPitch = !hasNote ? "Selecciona una nota" : target.rest ? "Es un silencio" : null;
  const [ratio, setRatio] = useState({ actual: "3", normal: "2" });
  const [text, setText] = useState("");
  const [tempo, setTempo] = useState({ bpm: "120", unit: "quarter", text: "" });
  const textAnchor = hasNote ? "la nota" : "el principio del compás";

  return (
    <aside style={style} aria-label="Paletas">
      <div style={styles.header}>
        <div>
          <div style={styles.title}>Paletas</div>
          <div style={styles.subtitle}>
            {hasNote
              ? `Nota seleccionada · ${measureLabel}`
              : hasMeasure
                ? `${measureLabel[0].toUpperCase()}${measureLabel.slice(1)} seleccionado`
                : "Toca una nota o un compás"}
          </div>
        </div>
        <button
          style={styles.close}
          onClick={onClose}
          title="Cerrar (F9)"
          aria-label="Cerrar las paletas"
        >
          <CloseIcon />
        </button>
      </div>
      <div style={styles.body}>
        <Section
          title="En la selección"
          hint={marks.length ? String(marks.length) : null}
          open={open.selection}
          onToggle={() => toggle("selection")}
        >
          {marks.length ? (
            marks.map((mark) => (
              <MarkChip
                key={`${mark.scope}:${mark.key}`}
                mark={mark}
                onAction={(action) => onMark(mark.scope, mark.key, action)}
              />
            ))
          ) : (
            <span style={styles.empty}>
              {hasMeasure
                ? "Sin dinámicas, barras ni repeticiones. Añádelas con las paletas de abajo."
                : "Selecciona una nota o un compás para ver y quitar sus marcas."}
            </span>
          )}
        </Section>

        <Section
          title="Dinámicas"
          hint={needNote}
          open={open.dynamics}
          onToggle={() => toggle("dynamics")}
        >
          {DYNAMICS.map((name) => (
            <Cell
              key={name}
              label={name}
              title={`Dinámica ${name} en la nota`}
              disabled={!hasNote}
              active={target.noteMarks.some((mark) => mark.key === `dynamic:${name}`)}
              onClick={() => onNote("dynamic", name)}
            >
              <span style={styles.dynamic}>{name}</span>
            </Cell>
          ))}
          <Cell
            wide
            label="Regulador <"
            title="Crescendo de principio a fin del compás (<)"
            disabled={!hasMeasure}
            onClick={() => onMeasure("hairpin", "crescendo")}
          />
          <Cell
            wide
            label="Regulador >"
            title="Diminuendo de principio a fin del compás (>)"
            disabled={!hasMeasure}
            onClick={() => onMeasure("hairpin", "diminuendo")}
          />
        </Section>

        <Section
          title="Grupos irregulares"
          hint={needNote}
          open={open.tuplets}
          onToggle={() => toggle("tuplets")}
        >
          <div style={styles.caption}>Convertir la nota en (Ctrl+2–9):</div>
          {Object.entries(TUPLETS).map(([actual, { label }]) => (
            <Cell
              key={actual}
              label={label}
              title={`${label}: ${actual} en el tiempo de ${TUPLETS[actual].normal} (Ctrl+${actual})`}
              disabled={!hasNote || target.tuplet}
              onClick={() => onNote("tuplet", Number(actual))}
            >
              <span style={styles.tupletNumber}>{actual}</span> {label}
            </Cell>
          ))}
          <div style={styles.inline}>
            <input
              style={styles.numberInput}
              type="number"
              min={2}
              max={16}
              value={ratio.actual}
              aria-label="Notas del grupo"
              onChange={(event) => setRatio({ ...ratio, actual: event.target.value })}
            />
            <span>en el tiempo de</span>
            <input
              style={styles.numberInput}
              type="number"
              min={1}
              max={16}
              value={ratio.normal}
              aria-label="En el tiempo de"
              onChange={(event) => setRatio({ ...ratio, normal: event.target.value })}
            />
            <Cell
              label="Crear"
              title="Grupo a medida (p. ej. 5 en el tiempo de 3)"
              disabled={!hasNote || target.tuplet}
              onClick={() =>
                onNote("tuplet", { actual: Number(ratio.actual), normal: Number(ratio.normal) })
              }
            />
          </div>
          <div style={styles.caption}>
            El OMR leyó las notas sin el número: agrúpalas desde la seleccionada (no cambian).
          </div>
          {GROUP_SIZES.map((size) => (
            <Cell
              key={size}
              wide
              label={`Agrupar ${size} notas`}
              title={`${TUPLETS[size].label} con la nota seleccionada y las ${size - 1} siguientes`}
              disabled={!hasNote || target.tuplet}
              onClick={() => onNote("group", size)}
            />
          ))}
          {target.tuplet && (
            <div style={styles.caption}>
              La nota ya es de un grupo: quítalo (✕) o sepáralo en «En la selección».
            </div>
          )}
        </Section>

        <Section
          title="Articulaciones y ligaduras"
          hint={needNote}
          open={open.articulations}
          onToggle={() => toggle("articulations")}
        >
          {ARTICULATIONS.map(([name, label]) => (
            <Cell
              key={name}
              wide
              label={label}
              disabled={!hasNote}
              active={target.noteMarks.some((mark) => mark.key === `articulation:${name}`)}
              onClick={() => onNote("articulation", name)}
            >
              <span style={styles.sign}>{ARTICULATION_SIGNS[name]}</span> {label}
            </Cell>
          ))}
          <Cell
            wide
            label="Calderón"
            disabled={!hasNote}
            active={target.noteMarks.some((mark) => mark.key === "fermata")}
            onClick={() => onNote("fermata")}
          />
          <Cell
            wide
            label="Ligadura de expresión"
            title="Hasta la nota siguiente (S)"
            disabled={!hasNote}
            active={target.noteMarks.some((mark) => mark.key === "slur")}
            onClick={() => onNote("slur")}
          />
        </Section>

        <Section
          title="Ornamentos y adornos"
          hint={needPitch}
          open={open.ornaments}
          onToggle={() => toggle("ornaments")}
        >
          {ORNAMENTS.map(([name, label]) => (
            <Cell
              key={name}
              wide
              label={label}
              disabled={!hasNote || target.rest}
              active={target.noteMarks.some((mark) => mark.key === `ornament:${name}`)}
              onClick={() => onNote("ornament", name)}
            >
              <span style={styles.sign}>{ORNAMENT_SIGNS[name]}</span> {label}
            </Cell>
          ))}
          <Cell
            wide
            label="Arpegio"
            title="En todo el acorde"
            disabled={!hasNote || target.rest}
            active={target.noteMarks.some((mark) => mark.key === "arpeggio")}
            onClick={() => onNote("arpeggio")}
          />
          <Cell
            wide
            label="Acciaccatura"
            title="Nota de adorno tachada delante de la nota (/)"
            disabled={!hasNote || target.rest}
            onClick={() => onNote("grace", "acciaccatura")}
          />
          <Cell
            wide
            label="Appoggiatura"
            title="Nota de adorno delante de la nota"
            disabled={!hasNote || target.rest}
            onClick={() => onNote("grace", "appoggiatura")}
          />
        </Section>

        <Section
          title="Barras de unión"
          hint={hasNote && target.beam === null ? "Solo corcheas o menores" : needNote}
          open={open.beams}
          onToggle={() => toggle("beams")}
        >
          {BEAM_MODES.map(([mode, label, title]) => (
            <Cell
              key={mode}
              wide
              label={label}
              title={title}
              disabled={!hasNote || target.beam === null}
              active={
                (mode === "start" && target.beam === "start") ||
                (mode === "none" && target.beam === "none")
              }
              onClick={() => onNote("beam", mode)}
            />
          ))}
        </Section>

        <Section
          title="Texto y tempo"
          hint={needMeasure}
          open={open.text}
          onToggle={() => toggle("text")}
        >
          <div style={styles.caption}>En {textAnchor}:</div>
          {TEXTS.map(({ text: value, below }) => (
            <Cell
              key={value}
              label={value}
              title={below ? "Texto de expresión (debajo)" : "Texto (encima)"}
              disabled={!hasMeasure}
              onClick={() => onMeasure("text", { text: value, below })}
            >
              <span style={below ? styles.expression : null}>{value}</span>
            </Cell>
          ))}
          <form
            style={styles.inline}
            onSubmit={(event) => {
              event.preventDefault();
              if (!text.trim()) return;
              onMeasure("text", { text, below: false });
              setText("");
            }}
          >
            <input
              style={styles.textInput}
              value={text}
              maxLength={120}
              placeholder="Otro texto…"
              aria-label="Texto libre"
              onChange={(event) => setText(event.target.value)}
            />
            <Cell label="Añadir" disabled={!hasMeasure || !text.trim()}>
              Añadir
            </Cell>
          </form>
          <form
            style={styles.inline}
            onSubmit={(event) => {
              event.preventDefault();
              onMeasure("tempo", { bpm: Number(tempo.bpm), unit: tempo.unit, text: tempo.text });
            }}
          >
            <select
              style={styles.select}
              value={tempo.unit}
              aria-label="Figura del metrónomo"
              onChange={(event) => setTempo({ ...tempo, unit: event.target.value })}
            >
              {Object.entries(TEMPO_UNITS).map(([unit, { label }]) => (
                <option key={unit} value={unit}>
                  {label}
                </option>
              ))}
            </select>
            <span>=</span>
            <input
              style={styles.numberInput}
              type="number"
              min={10}
              max={400}
              value={tempo.bpm}
              aria-label="Pulsos por minuto"
              onChange={(event) => setTempo({ ...tempo, bpm: event.target.value })}
            />
            <input
              style={styles.textInput}
              value={tempo.text}
              maxLength={60}
              placeholder="Allegro…"
              aria-label="Texto del tempo"
              onChange={(event) => setTempo({ ...tempo, text: event.target.value })}
            />
            <Cell label="Poner tempo" disabled={!hasMeasure}>
              Poner tempo
            </Cell>
          </form>
        </Section>

        <Section
          title="Barras de compás"
          hint={needMeasure}
          open={open.barlines}
          onToggle={() => toggle("barlines")}
        >
          {Object.entries(BARLINES).map(([kind, { label }]) => (
            <Cell
              key={kind}
              wide
              label={label}
              title={`Barra ${label.toLowerCase()} al final del compás`}
              disabled={!hasMeasure}
              active={hasMeasure && (target.barline || "regular") === kind}
              onClick={() => onMeasure("barline", kind)}
            />
          ))}
          <Cell
            wide
            label="Inicio repetición"
            title="Signo de repetición al principio del compás"
            disabled={!hasMeasure}
            active={target.measureMarks.some((mark) => mark.key === "repeat:start")}
            onClick={() => onMeasure("repeat", "start")}
          >
            |: Inicio repetición
          </Cell>
          <Cell
            wide
            label="Fin repetición"
            title="Signo de repetición al final del compás"
            disabled={!hasMeasure}
            active={target.measureMarks.some((mark) => mark.key === "repeat:end")}
            onClick={() => onMeasure("repeat", "end")}
          >
            :| Fin repetición
          </Cell>
        </Section>

        <Section
          title="Casillas y saltos"
          hint={needMeasure}
          open={open.repeats}
          onToggle={() => toggle("repeats")}
        >
          {[1, 2, 3].map((number) => (
            <Cell
              key={number}
              wide
              label={`Casilla ${number}ª`}
              title="Aplícala en el compás siguiente para alargarla"
              disabled={!hasMeasure}
              onClick={() => onMeasure("ending", number)}
            />
          ))}
          {Object.entries(JUMPS).map(([kind, { label }]) => (
            <Cell
              key={kind}
              wide
              label={label}
              disabled={!hasMeasure}
              active={target.measureMarks.some((mark) => mark.label === label)}
              onClick={() => onMeasure("jump", kind)}
            />
          ))}
        </Section>

        <Section
          title="Claves"
          hint={needMeasure}
          open={open.clefs}
          onToggle={() => toggle("clefs")}
        >
          {Object.entries(CLEFS).map(([id, { label, sign, line }]) => (
            <Cell
              key={id}
              wide
              label={`Clave de ${label}`}
              title="Desde el principio del compás"
              disabled={!hasMeasure}
              active={hasMeasure && target.clef?.sign === sign && target.clef?.line === line}
              onClick={() => onMeasure("clef", id)}
            />
          ))}
          <RereadOption reread={reread} onReread={onReread} what="clave" />
        </Section>

        <Section
          title="Armaduras"
          hint={needMeasure}
          open={open.keys}
          onToggle={() => toggle("keys")}
        >
          {KEYS.map(([fifths, name]) => (
            <Cell
              key={fifths}
              label={name}
              title={
                fifths === 0
                  ? "Sin alteraciones (Do mayor / La menor)"
                  : `${Math.abs(fifths)} ${fifths > 0 ? "sostenido" : "bemol"}${Math.abs(fifths) > 1 ? (fifths > 0 ? "s" : "es") : ""} (${name} mayor)`
              }
              disabled={!hasMeasure}
              active={hasMeasure && target.fifths === fifths}
              onClick={() => onMeasure("key", fifths)}
            >
              <span style={styles.keyCell}>
                <span>{fifths === 0 ? "0" : `${Math.abs(fifths)}${fifths > 0 ? "♯" : "♭"}`}</span>
                <span style={styles.keyName}>{name}</span>
              </span>
            </Cell>
          ))}
          <RereadOption reread={reread} onReread={onReread} what="armadura" />
        </Section>

        <Section
          title="Indicación de compás"
          hint={needMeasure}
          open={open.times}
          onToggle={() => toggle("times")}
        >
          {TIMES.map((value) => (
            <Cell
              key={value}
              label={value}
              title={`Compás ${value} desde aquí`}
              disabled={!hasMeasure}
              active={hasMeasure && target.time === value}
              onClick={() => onMeasure("time", value)}
            />
          ))}
        </Section>

        <Section
          title="Compases"
          hint={needMeasure}
          open={open.measures}
          onToggle={() => toggle("measures")}
        >
          <Cell
            wide
            label="Insertar antes"
            title="Compás vacío antes del seleccionado (Insert)"
            disabled={!hasMeasure}
            onClick={() => onMeasure("insert", "before")}
          />
          <Cell
            wide
            label="Insertar después"
            title="Compás vacío después del seleccionado"
            disabled={!hasMeasure}
            onClick={() => onMeasure("insert", "after")}
          />
          <Cell
            wide
            label="Copiar"
            title="Copia las notas del compás (Ctrl+C)"
            disabled={!hasMeasure}
            onClick={() => onMeasure("copy")}
          />
          <Cell
            wide
            label={clipboard ? `Pegar el ${clipboard}` : "Pegar"}
            title="Sustituye las notas del compás por las copiadas (Ctrl+V)"
            disabled={!hasMeasure || !clipboard}
            onClick={() => onMeasure("paste")}
          />
          <Cell
            wide
            label="Repetir en el siguiente"
            title="Copia este compás en el siguiente (R)"
            disabled={!hasMeasure}
            onClick={() => onMeasure("repeatMeasure")}
          />
          <Cell
            wide
            label="Unir con el siguiente"
            title="Quita la barra que lo separa del siguiente"
            disabled={!hasMeasure}
            onClick={() => onMeasure("merge")}
          />
          <Cell
            wide
            label="Borrar compás"
            title="Lo quita en todas las partes (Ctrl+Supr con el compás seleccionado)"
            disabled={!hasMeasure}
            onClick={() => onMeasure("delete")}
          />
        </Section>
      </div>
    </aside>
  );
}

/** Casilla «releer las notas» de las claves y las armaduras. */
function RereadOption({ reread, onReread, what }) {
  return (
    <label style={styles.reread}>
      <input
        type="checkbox"
        checked={reread}
        onChange={(event) => onReread(event.target.checked)}
      />
      <span>
        Releer las notas: el OMR leyó mal la {what} y las notas están bien colocadas en el
        pentagrama (cambian las alturas). Sin marcar, las alturas se conservan.
      </span>
    </label>
  );
}

const UI = {
  text: "#1E1538",
  muted: "#5B4E7A",
  primary: "#6D4AF0",
  primarySoft: "#EEE8FF",
  border: "#E4DCF7",
  borderStrong: "#D6CAF7",
  bg: "#F7F4FD",
};
const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const styles = {
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 8px 6px 14px",
    borderBottom: `1px solid ${UI.border}`,
  },
  title: { fontSize: 16, fontWeight: 700 },
  subtitle: { fontSize: 12, color: UI.muted },
  close: {
    minWidth: 40,
    minHeight: 40,
    border: "none",
    background: "transparent",
    color: UI.text,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  body: { overflowY: "auto", padding: "4px 8px 16px", minHeight: 0 },
  section: { borderBottom: `1px solid ${UI.border}`, padding: "2px 0 6px" },
  sectionHeader: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontFamily: FONT,
    color: UI.text,
    padding: "0 4px",
    textAlign: "left",
  },
  chevron: { width: 12, color: UI.muted },
  sectionTitle: { fontSize: 14, fontWeight: 600, flex: 1 },
  sectionHint: { fontSize: 12, color: UI.muted },
  grid: { display: "flex", flexWrap: "wrap", gap: 6, padding: "2px 4px 4px" },
  cell: {
    minWidth: 44,
    minHeight: 40,
    padding: "0 8px",
    borderRadius: 10,
    border: `1px solid ${UI.border}`,
    background: "#fff",
    color: UI.text,
    cursor: "pointer",
    fontFamily: FONT,
    fontSize: 14,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  cellWide: { flex: "1 1 45%", justifyContent: "flex-start" },
  cellActive: { background: UI.primarySoft, border: `1px solid ${UI.primary}`, fontWeight: 600 },
  dynamic: {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontStyle: "italic",
    fontWeight: 700,
    fontSize: 17,
  },
  sign: { width: 14, textAlign: "center", fontWeight: 700 },
  keyCell: { display: "flex", flexDirection: "column", alignItems: "center", lineHeight: "15px" },
  keyName: { fontSize: 11, color: UI.muted },
  reread: {
    display: "flex",
    gap: 8,
    alignItems: "flex-start",
    fontSize: 12,
    color: UI.muted,
    padding: "6px 2px 0",
    flexBasis: "100%",
    cursor: "pointer",
  },
  empty: { fontSize: 13, color: UI.muted, padding: "2px 2px 4px" },
  caption: { flexBasis: "100%", fontSize: 12, color: UI.muted, padding: "4px 2px 0" },
  inline: {
    flexBasis: "100%",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    fontSize: 13,
    color: UI.muted,
  },
  numberInput: {
    width: 56,
    minHeight: 38,
    borderRadius: 10,
    border: `1px solid ${UI.border}`,
    padding: "0 8px",
    fontFamily: FONT,
    fontSize: 14,
    color: UI.text,
  },
  textInput: {
    flex: "1 1 120px",
    minWidth: 0,
    minHeight: 38,
    borderRadius: 10,
    border: `1px solid ${UI.border}`,
    padding: "0 10px",
    fontFamily: FONT,
    fontSize: 14,
    color: UI.text,
  },
  select: {
    minHeight: 38,
    borderRadius: 10,
    border: `1px solid ${UI.border}`,
    padding: "0 6px",
    fontFamily: FONT,
    fontSize: 14,
    color: UI.text,
    background: "#fff",
  },
  tupletNumber: { fontWeight: 700, fontStyle: "italic" },
  expression: { fontStyle: "italic", fontFamily: 'Georgia, "Times New Roman", serif' },
  mark: {
    display: "inline-flex",
    alignItems: "center",
    gap: 2,
    padding: "2px 2px 2px 10px",
    borderRadius: 999,
    background: UI.primarySoft,
    border: `1px solid ${UI.borderStrong}`,
    fontSize: 13,
  },
  markLabel: { marginRight: 4 },
  markAction: {
    border: "none",
    background: "#fff",
    borderRadius: 999,
    minHeight: 30,
    padding: "0 8px",
    fontSize: 12,
    cursor: "pointer",
    fontFamily: FONT,
    color: UI.primary,
    fontWeight: 600,
  },
  markRemove: {
    border: "none",
    background: "transparent",
    minWidth: 32,
    minHeight: 32,
    borderRadius: 999,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    color: UI.text,
  },
};
