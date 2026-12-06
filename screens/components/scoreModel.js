/**
 * Modelo editable de la partitura: el DOM del MusicXML.
 *
 * El editor no tiene un modelo propio: lee y modifica directamente el documento
 * MusicXML, que es lo que se guarda y se exporta (Verovio solo lo dibuja). Aquí
 * están las operaciones sobre ese documento, sin nada de dibujo, para poder
 * probarlas por separado (ver __tests__/scoreModel.test.js).
 */

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Nombre de cada semitono dentro de la octava (con sostenidos, salvo Mi♭ y Si♭).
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

// Figuras: duración en negras.
export const NOTE_TYPES = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 1 / 2,
  "16th": 1 / 4,
  "32nd": 1 / 8,
};
const TYPE_NAMES = {
  whole: "redonda",
  half: "blanca",
  quarter: "negra",
  eighth: "corchea",
  "16th": "semicorchea",
  "32nd": "fusa",
  "64th": "semifusa",
};
// Barras de unión que lleva cada figura (corchea 1, semicorchea 2…).
const BEAM_LEVELS = { eighth: 1, "16th": 2, "32nd": 3, "64th": 4 };
const ACCIDENTALS = {
  "-2": "flat-flat",
  "-1": "flat",
  0: "natural",
  1: "sharp",
  2: "double-sharp",
};
// Orden de los hijos de <note> según el esquema de MusicXML (hay que respetarlo al insertar).
const NOTE_CHILD_ORDER = [
  "grace",
  "cue",
  "chord",
  "pitch",
  "unpitched",
  "rest",
  "duration",
  "tie",
  "instrument",
  "footnote",
  "level",
  "voice",
  "type",
  "dot",
  "accidental",
  "time-modification",
  "stem",
  "notehead",
  "notehead-text",
  "staff",
  "beam",
  "notations",
  "lyric",
  "play",
  "listen",
];

/** Prefijo de los ids internos que el editor pone a cada <note> (no se guardan). */
const NOTE_ID_PREFIX = "en";

/**
 * Lee el texto MusicXML y numera las notas (`id="en0"`, `en1`…): Verovio no
 * conserva los ids del MusicXML, así que el editor usa los suyos.
 * Lanza un Error si el XML está mal formado.
 */
export function parseScore(text) {
  const xmlDoc = new DOMParser().parseFromString(text, "application/xml");
  if (xmlDoc.querySelector("parsererror")) {
    throw new Error("El MusicXML no está bien formado.");
  }
  xmlDoc
    .querySelectorAll("note")
    .forEach((note, i) => note.setAttribute("id", `${NOTE_ID_PREFIX}${i}`));
  return xmlDoc;
}

/** MusicXML del documento sin los ids internos del editor. */
export function serializeScore(xmlDoc) {
  const copy = xmlDoc.cloneNode(true);
  copy
    .querySelectorAll(`note[id^='${NOTE_ID_PREFIX}']`)
    .forEach((note) => note.removeAttribute("id"));
  return new XMLSerializer().serializeToString(copy);
}

/** <note> con el id interno `id`, o null. */
export const findNote = (xmlDoc, id) => (id ? xmlDoc.querySelector(`note[id="${id}"]`) : null);

/** Compases de la primera parte, en el mismo orden que los dibuja Verovio. */
export const scoreMeasures = (xmlDoc) => [
  ...xmlDoc.querySelector("part").querySelectorAll(":scope > measure"),
];

// ---------------------------------------------------------------- utilidades

/** Hijo directo `tag` de `el`, o null. */
const child = (el, tag) => [...el.children].find((c) => c.tagName === tag) || null;

/** Inserta `el` en `noteEl` en la posición que le toca según el esquema. */
function insertInOrder(noteEl, el) {
  const index = NOTE_CHILD_ORDER.indexOf(el.tagName);
  const before = [...noteEl.children].find((c) => NOTE_CHILD_ORDER.indexOf(c.tagName) > index);
  noteEl.insertBefore(el, before || null);
}

/** Crea `<tag>text</tag>` en el documento de `ref`. */
function element(ref, tag, text) {
  const el = ref.ownerDocument.createElement(tag);
  if (text != null) el.textContent = String(text);
  return el;
}

/** Valor vigente en `measure` de un dato de <attributes> (divisiones, armadura…), o null. */
function attributeAt(measure, selector) {
  let value = null;
  for (const m of measure.parentNode.children) {
    if (m.tagName !== "measure") continue;
    const found = [...m.querySelectorAll(`:scope > attributes ${selector}`)].pop();
    if (found) value = found.textContent;
    if (m === measure) break;
  }
  return value;
}

/** Notas de un acorde: la principal y las que llevan <chord/> detrás. */
function chordGroup(noteEl) {
  let head = noteEl;
  while (child(head, "chord")) head = head.previousElementSibling;
  const group = [head];
  for (let n = head.nextElementSibling; n?.tagName === "note" && child(n, "chord");) {
    group.push(n);
    n = n.nextElementSibling;
  }
  return group;
}

/** Altura MIDI de una nota (null si es un silencio). */
function midiOf(noteEl) {
  const pitch = child(noteEl, "pitch");
  if (!pitch) return null;
  return (
    (Number(child(pitch, "octave").textContent) + 1) * 12 +
    SEMITONES[child(pitch, "step").textContent] +
    Number(child(pitch, "alter")?.textContent || 0)
  );
}

/** Alteración que da la armadura (`fifths`) a un nombre de nota. */
function keyAlter(step, fifths) {
  if (fifths > 0) return "FCGDAEB".indexOf(step) < fifths ? 1 : 0;
  if (fifths < 0) return "BEADGCF".indexOf(step) < -fifths ? -1 : 0;
  return 0;
}

/** Siguiente id interno libre. */
function nextNoteId(xmlDoc) {
  let max = -1;
  xmlDoc.querySelectorAll(`note[id^='${NOTE_ID_PREFIX}']`).forEach((n) => {
    max = Math.max(max, Number(n.getAttribute("id").slice(NOTE_ID_PREFIX.length)) || 0);
  });
  return `${NOTE_ID_PREFIX}${max + 1}`;
}

/**
 * Recalcula las alteraciones escritas (<accidental>) de un compás: se escribe
 * una cuando la altura no es la que darían la armadura y las notas anteriores
 * del compás. Las notas que continúan una ligadura desde el compás anterior no
 * la llevan.
 */
export function refreshAccidentals(measure) {
  const fifths = Number(attributeAt(measure, "key fifths")) || 0;
  const state = {};
  for (const noteEl of measure.querySelectorAll(":scope > note")) {
    const pitch = child(noteEl, "pitch");
    if (!pitch) continue;
    const step = child(pitch, "step").textContent;
    const key = step + child(pitch, "octave").textContent;
    const alter = Number(child(pitch, "alter")?.textContent || 0);
    const tiedIn = noteEl.querySelector(':scope > tie[type="stop"]') && !(key in state);
    const expected = key in state ? state[key] : keyAlter(step, fifths);
    let accidental = child(noteEl, "accidental");
    if (alter !== expected && !tiedIn && ACCIDENTALS[alter]) {
      if (!accidental) {
        accidental = element(noteEl, "accidental");
        insertInOrder(noteEl, accidental);
      }
      accidental.textContent = ACCIDENTALS[alter];
    } else {
      accidental?.remove();
    }
    state[key] = alter;
  }
}

/**
 * Rehace las barras de unión de un compás tras una edición: por voz y nivel,
 * cada grupo queda begin/continue…/end, y los grupos de una sola nota pierden
 * la barra (se dibujan con corchete).
 */
export function repairBeams(measure) {
  const voices = {};
  for (const noteEl of measure.querySelectorAll(":scope > note")) {
    if (child(noteEl, "chord")) continue;
    const voice = child(noteEl, "voice")?.textContent || "1";
    (voices[voice] ||= []).push(noteEl);
  }
  for (const notes of Object.values(voices)) {
    for (let level = 1; level <= 4; level++) {
      const groups = [];
      let current = [];
      const close = () => {
        if (current.length) groups.push(current);
        current = [];
      };
      for (const noteEl of notes) {
        const beam = [...noteEl.querySelectorAll(":scope > beam")].find(
          (b) => (b.getAttribute("number") || "1") === String(level)
        );
        if (!beam) {
          close();
          continue;
        }
        if (beam.textContent.includes("hook")) continue;
        if (beam.textContent === "begin") close();
        current.push(beam);
        if (beam.textContent === "end") close();
      }
      close();
      for (const group of groups) {
        if (group.length === 1) {
          group[0].remove();
          continue;
        }
        group.forEach((beam, i) => {
          beam.textContent = i === 0 ? "begin" : i === group.length - 1 ? "end" : "continue";
        });
      }
    }
  }
}

/** Multiplica las divisiones de la parte (y todas sus duraciones) por `factor`. */
function rescaleDivisions(part, factor) {
  part
    .querySelectorAll("divisions, note > duration, backup > duration, forward > duration")
    .forEach((el) => {
      el.textContent = String(Number(el.textContent) * factor);
    });
}

/** Factor (potencia de 2) por el que hay que multiplicar las divisiones para poder escribir `quarters`. */
function divisionsFactor(measure, quarters) {
  const divisions = Number(attributeAt(measure, "divisions")) || 1;
  let factor = 1;
  while (!Number.isInteger(quarters * divisions * factor) && factor < 1024) factor *= 2;
  return factor;
}

const dottedQuarters = (type, dots) => NOTE_TYPES[type] * (2 - 1 / 2 ** dots);

// ---------------------------------------------------------------- ediciones

/** Sube o baja `delta` semitonos una <note>. Devuelve false si es un silencio (no cambia nada). */
export function transposeNote(noteEl, delta) {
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
  refreshAccidentals(noteEl.closest("measure"));
  return true;
}

/** Pone la alteración `alter` (-1 ♭, 0 ♮, 1 ♯) a una nota. Devuelve false si no cambia nada. */
export function setAlter(noteEl, alter) {
  const pitch = child(noteEl, "pitch");
  if (!pitch) return false;
  const current = Number(child(pitch, "alter")?.textContent || 0);
  if (current === alter) return false;
  let alterEl = child(pitch, "alter");
  if (alter) {
    if (!alterEl) {
      alterEl = element(noteEl, "alter");
      pitch.insertBefore(alterEl, child(pitch, "octave"));
    }
    alterEl.textContent = String(alter);
  } else {
    alterEl?.remove();
  }
  refreshAccidentals(noteEl.closest("measure"));
  return true;
}

/**
 * Pone el nombre de nota `step` ("A"–"G") en la octava más cercana a la nota
 * anterior (o a la propia), con la alteración de la armadura. Si era un
 * silencio, pasa a ser una nota. Sin `step`, usa el nombre de la nota anterior.
 */
export function setStep(noteEl, step = null) {
  const measure = noteEl.closest("measure");
  const notes = [...noteEl.ownerDocument.querySelectorAll("note")];
  const previous = notes
    .slice(0, notes.indexOf(noteEl))
    .reverse()
    .find((n) => child(n, "pitch"));
  // Sin nombre: el de la nota anterior (para convertir un silencio en nota).
  step ??= previous ? child(child(previous, "pitch"), "step").textContent : "B";
  if (!(step in SEMITONES)) return false;
  const reference = midiOf(noteEl) ?? (previous ? midiOf(previous) : 71); // Si4 por defecto
  const alter = keyAlter(step, Number(attributeAt(measure, "key fifths")) || 0);
  // Octava cuya altura queda más cerca de la referencia.
  const base = SEMITONES[step] + alter;
  const octave = Math.round((reference - base) / 12) - 1;

  let pitch = child(noteEl, "pitch");
  if (!pitch) {
    child(noteEl, "rest")?.remove();
    pitch = element(noteEl, "pitch");
    insertInOrder(noteEl, pitch);
  }
  pitch.replaceChildren(
    element(noteEl, "step", step),
    ...(alter ? [element(noteEl, "alter", alter)] : []),
    element(noteEl, "octave", octave)
  );
  refreshAccidentals(measure);
  return true;
}

/** Si cambiar a esa figura obliga a multiplicar las divisiones de toda la parte. */
export function durationNeedsRescale(noteEl, type, dots = 0) {
  return divisionsFactor(noteEl.closest("measure"), dottedQuarters(type, dots)) > 1;
}

/**
 * Cambia la figura (y los puntillos) de una nota o silencio, y de todo su acorde.
 * Devuelve false si no se puede (tresillos, pendiente) o no cambia nada.
 */
export function setDuration(noteEl, type, dots = 0) {
  if (!(type in NOTE_TYPES)) return false;
  const group = chordGroup(noteEl);
  if (group.some((n) => child(n, "time-modification"))) return false;
  const head = group[0];
  if (
    child(head, "type")?.textContent === type &&
    head.querySelectorAll(":scope > dot").length === dots
  ) {
    return false;
  }
  const measure = noteEl.closest("measure");
  const quarters = dottedQuarters(type, dots);
  const factor = divisionsFactor(measure, quarters);
  if (factor > 1) rescaleDivisions(measure.parentNode, factor);
  const units = quarters * Number(attributeAt(measure, "divisions"));

  for (const n of group) {
    let duration = child(n, "duration");
    if (!duration) {
      duration = element(n, "duration");
      insertInOrder(n, duration);
    }
    duration.textContent = String(units);
    let typeEl = child(n, "type");
    if (!typeEl) {
      typeEl = element(n, "type");
      insertInOrder(n, typeEl);
    }
    typeEl.textContent = type;
    n.querySelectorAll(":scope > dot").forEach((d) => d.remove());
    for (let i = 0; i < dots; i++) insertInOrder(n, element(n, "dot"));
    child(n, "rest")?.removeAttribute("measure");
    // Barras de unión de más (o todas, si ya no es corchea o menor).
    n.querySelectorAll(":scope > beam").forEach((beam) => {
      if (Number(beam.getAttribute("number") || 1) > (BEAM_LEVELS[type] || 0)) beam.remove();
    });
  }
  repairBeams(measure);
  return true;
}

/**
 * Borra una nota: una nota pasa a ser un silencio de la misma duración (el
 * compás sigue completo), un silencio se quita, y una nota de un acorde se quita
 * del acorde. Devuelve el id de la nota que conviene seleccionar después.
 */
export function deleteNote(noteEl) {
  const measure = noteEl.closest("measure");
  const group = chordGroup(noteEl);
  let selectId = noteEl.getAttribute("id");

  if (group.length > 1) {
    const remaining = group.filter((n) => n !== noteEl);
    if (noteEl === group[0]) {
      // La siguiente nota pasa a ser la principal del acorde, con sus barras.
      const next = remaining[0];
      child(next, "chord").remove();
      noteEl.querySelectorAll(":scope > beam").forEach((beam) => insertInOrder(next, beam));
    }
    selectId = remaining[0].getAttribute("id");
    noteEl.remove();
  } else if (child(noteEl, "pitch")) {
    for (const tag of [
      "pitch",
      "accidental",
      "stem",
      "notehead",
      "tie",
      "beam",
      "notations",
      "lyric",
    ]) {
      noteEl.querySelectorAll(`:scope > ${tag}`).forEach((el) => el.remove());
    }
    insertInOrder(noteEl, element(noteEl, "rest"));
  } else {
    const neighbour =
      noteEl.nextElementSibling?.tagName === "note"
        ? noteEl.nextElementSibling
        : noteEl.previousElementSibling?.tagName === "note"
          ? noteEl.previousElementSibling
          : null;
    selectId = neighbour?.getAttribute("id") ?? null;
    noteEl.remove();
  }
  repairBeams(measure);
  refreshAccidentals(measure);
  return selectId;
}

/** Inserta detrás (del acorde) de `noteEl` una copia suya sin ligaduras ni barras. Devuelve la nota nueva. */
export function insertNoteAfter(noteEl) {
  const group = chordGroup(noteEl);
  const copy = group[0].cloneNode(true);
  for (const tag of ["chord", "beam", "tie", "notations", "lyric", "accidental"]) {
    copy.querySelectorAll(`:scope > ${tag}`).forEach((el) => el.remove());
  }
  child(copy, "rest")?.removeAttribute("measure");
  copy.setAttribute("id", nextNoteId(noteEl.ownerDocument));
  group.at(-1).after(copy);
  refreshAccidentals(noteEl.closest("measure"));
  return copy;
}

/** Nota anterior (`-1`) o siguiente (`1`) a `noteEl`, sin contar las de acorde. */
export function adjacentNote(noteEl, direction) {
  const notes = [...noteEl.ownerDocument.querySelectorAll("note")].filter(
    (n) => n === noteEl || !child(n, "chord")
  );
  return notes[notes.indexOf(noteEl) + direction] || null;
}

/** Texto corto de una <note>: compás, altura y figura (p. ej. "compás 3 · F♯4 · negra"). */
export function describeNote(noteEl) {
  const measure = noteEl.closest("measure")?.getAttribute("number");
  const pitch = noteEl.querySelector("pitch");
  const accidental = { 1: "♯", "-1": "♭" }[pitch?.querySelector("alter")?.textContent] || "";
  const name = pitch
    ? `${pitch.querySelector("step").textContent}${accidental}${pitch.querySelector("octave").textContent}`
    : "silencio";
  const type = noteEl.querySelector("type")?.textContent;
  const dots = noteEl.querySelectorAll(":scope > dot").length;
  const figure = `${TYPE_NAMES[type] || type || ""}${dots ? " con puntillo" : ""}`;
  return `compás ${measure} · ${name} · ${figure}`;
}

/** Primera indicación de compás del documento (<time>), o null. */
export const firstTime = (xmlDoc) => xmlDoc.querySelector("time");

/** Indicación de compás que el motor dedujo pero que no está impresa ("2/4"), o null. */
export function findInferredTime(xmlDoc) {
  const time = firstTime(xmlDoc);
  if (time?.getAttribute("print-object") !== "no") return null;
  return `${time.querySelector("beats")?.textContent}/${time.querySelector("beat-type")?.textContent}`;
}

/** Fija un <time> a `value` ("3/4") y lo hace visible. */
export function setTime(timeEl, value) {
  const [beats, beatType] = value.split("/");
  timeEl.querySelector("beats").textContent = beats;
  timeEl.querySelector("beat-type").textContent = beatType;
  timeEl.removeAttribute("print-object");
}

// ---------------------------------------------------------------- compases

/** Compases de una parte, en orden. */
const measuresOf = (part) => [...part.querySelectorAll(":scope > measure")];

/** Indicación de compás vigente en `measure` (`{ beats, beatType }`), o null. */
export function timeAt(measure) {
  const beats = Number(attributeAt(measure, "time beats"));
  const beatType = Number(attributeAt(measure, "time beat-type"));
  return beats && beatType ? { beats, beatType } : null;
}

/**
 * Duración de un compás en divisiones: hasta donde llega la voz más larga
 * (se siguen <backup> y <forward>; las notas de acorde y de adorno no avanzan).
 * Devuelve null si el compás es un silencio de compás entero (dura lo que haga falta).
 */
export function measureLength(measure) {
  let position = 0;
  let longest = 0;
  for (const el of measure.children) {
    const duration = Number(child(el, "duration")?.textContent || 0);
    if (el.tagName === "note") {
      if (child(el, "rest")?.getAttribute("measure") === "yes") return null;
      if (child(el, "grace") || child(el, "chord")) continue;
      position += duration;
    } else if (el.tagName === "backup") {
      position -= duration;
    } else if (el.tagName === "forward") {
      position += duration;
    }
    longest = Math.max(longest, position);
  }
  return longest;
}

/**
 * Relleno de un compás: <forward> y silencios invisibles, que el OMR pone donde
 * no ha sabido leer nada para que el compás dure lo que pide la indicación.
 * Solo se cuenta en compases de una voz (con varias, <forward> es normal).
 */
function paddingElements(measure) {
  if (measure.querySelector(":scope > backup")) return [];
  return [...measure.children].filter(
    (el) =>
      el.tagName === "forward" ||
      (el.tagName === "note" && el.getAttribute("print-object") === "no" && child(el, "rest"))
  );
}

/** Duración del relleno de un compás, en divisiones. */
export function measurePadding(measure) {
  return paddingElements(measure).reduce(
    (total, el) => total + Number(child(el, "duration")?.textContent || 0),
    0
  );
}

/** Número con hasta dos decimales y coma decimal ("2,5"). */
const formatNumber = (value) => String(Math.round(value * 100) / 100).replace(".", ",");

/**
 * Comprueba la duración de cada compás frente a su indicación de compás.
 * Devuelve `Map<número, { ok, reason }>` con los compases que se han podido
 * comprobar. Un primer compás más corto (anacrusa) o un último más corto se
 * dan por buenos. Un compás que cuadra gracias al relleno invisible del OMR
 * tampoco está bien: seguramente faltan notas.
 */
export function measureLengthChecks(xmlDoc) {
  const checks = new Map();
  for (const part of xmlDoc.querySelectorAll("part")) {
    const measures = measuresOf(part);
    measures.forEach((measure, index) => {
      const number = measure.getAttribute("number");
      const time = timeAt(measure);
      const length = measureLength(measure);
      if (!time || length === null || measure.getAttribute("implicit") === "yes") return;
      const beatUnits = (Number(attributeAt(measure, "divisions")) * 4) / time.beatType;
      const diff = length - time.beats * beatUnits;
      const shortEdge = diff < 0 && (index === 0 || index === measures.length - 1);
      const padding = measurePadding(measure);
      const previous = checks.get(number);
      if ((diff === 0 || shortEdge) && padding === 0) {
        if (!previous) checks.set(number, { ok: true, reason: null });
        return;
      }
      const reason =
        diff === 0 || shortEdge
          ? `Puede que falten notas: el motor ha rellenado ${formatNumber(padding / beatUnits)} ` +
            `de ${time.beats} partes con un silencio invisible.`
          : `La duración no cuadra: tiene ${formatNumber(length / beatUnits)} de ${time.beats} partes ` +
            `(${diff > 0 ? "sobra" : "falta"} ${formatNumber(Math.abs(diff) / beatUnits)}).`;
      checks.set(number, { ok: false, reason });
    });
  }
  return checks;
}

/**
 * Une un compás con el siguiente (en todas las partes): pasa al primero todo
 * el contenido del segundo, quita la barra que los separaba y borra el segundo.
 * Sirve para arreglar los compases que el OMR parte con una barra falsa. El
 * relleno invisible de los dos (ver measurePadding) se quita: ya no tiene
 * sentido, y así la comprobación de duración dice si falta algo. Los números
 * de compás se conservan (la confianza del OMR se refiere a ellos).
 * Devuelve false si no hay compás siguiente.
 */
export function mergeMeasureWithNext(measure) {
  const index = measuresOf(measure.parentNode).indexOf(measure);
  const parts = [...measure.ownerDocument.querySelectorAll("part")];
  if (index < 0 || parts.some((part) => !measuresOf(part)[index + 1])) return false;
  for (const part of parts) {
    const [first, second] = measuresOf(part).slice(index, index + 2);
    for (const el of [...paddingElements(first), ...paddingElements(second)]) el.remove();
    // La barra derecha del primero (la que sobra) y la izquierda del segundo.
    first
      .querySelectorAll(':scope > barline:not([location]), :scope > barline[location="right"]')
      .forEach((barline) => barline.remove());
    for (const el of [...second.children]) {
      const leftBarline = el.tagName === "barline" && el.getAttribute("location") === "left";
      if (!leftBarline && el.tagName !== "print") first.appendChild(el);
    }
    second.remove();
    refreshAccidentals(first);
  }
  return true;
}
