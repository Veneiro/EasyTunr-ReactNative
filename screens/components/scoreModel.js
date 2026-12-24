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
  "64th": 1 / 16,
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
export const BEAM_LEVELS = { eighth: 1, "16th": 2, "32nd": 3, "64th": 4 };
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
 * Atributo interno de una nota que el usuario ha dejado sin barra de unión: la
 * barra automática no la vuelve a unir. No se guarda en el MusicXML.
 */
export const NO_BEAM = "nobeam";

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
  copy.querySelectorAll(`note[${NO_BEAM}]`).forEach((note) => note.removeAttribute(NO_BEAM));
  return new XMLSerializer().serializeToString(copy);
}

/**
 * MusicXML para dibujar en el editor: igual que el documento, pero con los
 * silencios invisibles a la vista (el editor los pinta en gris) y con una figura
 * aproximada si no la tienen, para que Verovio los dibuje como silencios.
 */
export function renderableScore(xmlDoc) {
  const copy = xmlDoc.cloneNode(true);
  for (const note of copy.querySelectorAll('note[print-object="no"]')) {
    if (!child(note, "rest")) continue;
    note.removeAttribute("print-object");
    if (child(note, "type")) continue;
    const measure = note.closest("measure");
    const quarters =
      Number(child(note, "duration")?.textContent || 0) /
      (Number(attributeAt(measure, "divisions")) || 1);
    const types = Object.keys(NOTE_TYPES);
    const type = types.find((t) => NOTE_TYPES[t] <= quarters + 1e-9) || types[types.length - 1];
    insertInOrder(note, element(note, "type", type));
    if (quarters >= NOTE_TYPES[type] * 1.5 - 1e-9 && type !== "whole") {
      insertInOrder(note, element(note, "dot"));
    }
  }
  return new XMLSerializer().serializeToString(copy);
}

/** <note> con el id interno `id`, o null. */
export const findNote = (xmlDoc, id) => (id ? xmlDoc.querySelector(`note[id="${id}"]`) : null);

/** Compases de la primera parte, en el mismo orden que los dibuja Verovio. */
export const scoreMeasures = (xmlDoc) => [
  ...xmlDoc.querySelector("part").querySelectorAll(":scope > measure"),
];

/**
 * Notas que dibuja Verovio en un compás, agrupadas por voz (en orden de voz),
 * para emparejarlas con el dibujo. Los silencios invisibles también cuentan: el
 * editor los dibuja en gris (`renderableScore`), como MuseScore, para poder
 * seleccionarlos y borrarlos.
 */
export function drawnNotesByVoice(measure) {
  const byVoice = {};
  for (const note of measure.querySelectorAll(":scope > note")) {
    (byVoice[voiceOf(note)] ||= []).push(note);
  }
  return Object.keys(byVoice)
    .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b))
    .map((voice) => byVoice[voice]);
}

// ---------------------------------------------------------------- utilidades

/** Hijo directo `tag` de `el`, o null. */
export const child = (el, tag) => [...el.children].find((c) => c.tagName === tag) || null;

/** Inserta `el` en `noteEl` en la posición que le toca según el esquema. */
export function insertInOrder(noteEl, el) {
  const index = NOTE_CHILD_ORDER.indexOf(el.tagName);
  const before = [...noteEl.children].find((c) => NOTE_CHILD_ORDER.indexOf(c.tagName) > index);
  noteEl.insertBefore(el, before || null);
}

/** Crea `<tag>text</tag>` en el documento de `ref`. */
export function element(ref, tag, text) {
  const el = ref.ownerDocument.createElement(tag);
  if (text != null) el.textContent = String(text);
  return el;
}

/** Valor vigente en `measure` de un dato de <attributes> (divisiones, armadura…), o null. */
export function attributeAt(measure, selector) {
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
export function chordGroup(noteEl) {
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
export function midiOf(noteEl) {
  const pitch = child(noteEl, "pitch");
  if (!pitch) return null;
  return (
    (Number(child(pitch, "octave").textContent) + 1) * 12 +
    SEMITONES[child(pitch, "step").textContent] +
    Number(child(pitch, "alter")?.textContent || 0)
  );
}

/** Alteración que da la armadura (`fifths`) a un nombre de nota. */
export function keyAlter(step, fifths) {
  if (fifths > 0) return "FCGDAEB".indexOf(step) < fifths ? 1 : 0;
  if (fifths < 0) return "BEADGCF".indexOf(step) < -fifths ? -1 : 0;
  return 0;
}

/** Altura MIDI de un nombre de nota con alteración y octava. */
export const midiOfPitch = (step, alter, octave) => (octave + 1) * 12 + SEMITONES[step] + alter;

/** Octava en la que `step` + `alter` queda más cerca de la altura MIDI `reference`. */
export const nearestOctave = (step, alter, reference) =>
  Math.round((reference - SEMITONES[step] - alter) / 12) - 1;

/** Armadura vigente en el compás (número de alteraciones: + sostenidos, − bemoles). */
export const fifthsAt = (measure) => Number(attributeAt(measure, "key fifths")) || 0;

/** Voz de una nota (o de un <forward>) según su <voice>; "1" si no la indica. */
export const voiceOf = (el) => child(el, "voice")?.textContent || "1";

/** Silencio invisible: relleno que pone el OMR (Verovio no lo dibuja). */
export const isHiddenRest = (el) =>
  el.tagName === "note" && el.getAttribute("print-object") === "no" && !!child(el, "rest");

/** Escribe en <pitch> el nombre, la alteración y la octava (sustituye lo que hubiera). */
export function writePitch(pitch, step, alter, octave) {
  pitch.replaceChildren(
    element(pitch, "step", step),
    ...(alter ? [element(pitch, "alter", alter)] : []),
    element(pitch, "octave", octave)
  );
}

/** Siguiente id interno libre. */
export function nextNoteId(xmlDoc) {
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
  const fifths = fifthsAt(measure);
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

/**
 * Duración de un grupo de barras de unión, en divisiones: la parte del compás
 * (negra en 2/4, 3/4, 4/4…) o, en los compases compuestos (3/8, 6/8, 9/8,
 * 12/8…), la parte con puntillo (tres corcheas).
 */
function beamGroupLength(measure) {
  const divisions = Number(attributeAt(measure, "divisions")) || 1;
  const time = timeAt(measure);
  if (!time) return divisions;
  const unit = (divisions * 4) / time.beatType;
  return time.beatType >= 8 && time.beats % 3 === 0 ? unit * 3 : unit;
}

/** Escribe las barras de unión de un grupo de notas (corcheas o menores) desde cero. */
export function writeBeams(group) {
  group.forEach((n) => n.querySelectorAll(":scope > beam").forEach((b) => b.remove()));
  const levels = group.map((n) => BEAM_LEVELS[child(n, "type")?.textContent] || 0);
  for (let level = 1; level <= 4; level++) {
    let i = 0;
    while (i < group.length) {
      if (levels[i] < level) {
        i++;
        continue;
      }
      let end = i;
      while (end + 1 < group.length && levels[end + 1] >= level) end++;
      for (let k = i; k <= end; k++) {
        let value;
        if (i === end) {
          // Una sola nota con esta barra: medio corchete hacia la nota de al lado.
          value = level === 1 ? null : k === 0 ? "forward hook" : "backward hook";
        } else {
          value = k === i ? "begin" : k === end ? "end" : "continue";
        }
        if (!value) continue;
        const beam = element(group[k], "beam", value);
        beam.setAttribute("number", level);
        insertInOrder(group[k], beam);
      }
      i = end + 1;
    }
  }
}

/**
 * Une con barras las corcheas (y figuras menores) de cada parte del compás, como
 * hace MuseScore al escribir: los silencios y el relleno cortan el grupo. Solo se
 * rehacen los grupos con alguna nota sin barra (las notas nuevas o cambiadas);
 * los que ya estaban unidos (lo que leyó el OMR) se dejan como están.
 */
export function autoBeam(measure) {
  const length = beamGroupLength(measure);
  const voices = {};
  let position = 0;
  for (const el of measure.children) {
    const duration = Number(child(el, "duration")?.textContent || 0);
    if (el.tagName === "note") {
      if (child(el, "grace") || child(el, "chord")) continue;
      (voices[voiceOf(el)] ||= []).push({ el, onset: position });
      position += duration;
    } else if (el.tagName === "backup") {
      position -= duration;
    } else if (el.tagName === "forward") {
      position += duration;
      Object.values(voices).forEach((list) => list.push({ el: null, onset: position }));
    }
  }
  // Las notas que el usuario dejó sin barra (`nobeam`, ver scoreBeams.js) cortan el grupo.
  const beamable = (el) =>
    el &&
    child(el, "pitch") &&
    !el.hasAttribute(NO_BEAM) &&
    BEAM_LEVELS[child(el, "type")?.textContent];
  const hasBeam = (el) =>
    !!el.querySelector(':scope > beam:not([number]), :scope > beam[number="1"]');
  for (const list of Object.values(voices)) {
    let group = [];
    let groupIndex = null;
    const close = () => {
      if (group.length >= 2 && group.some((n) => !hasBeam(n))) writeBeams(group);
      group = [];
    };
    // Las notas de un grupo irregular se unen entre ellas (aunque pasen de una
    // parte a otra) y no con las de fuera.
    const tupletOf = tupletIds(list.map((item) => item.el));
    list.forEach(({ el, onset }, i) => {
      if (!beamable(el)) {
        close();
        return;
      }
      const index = tupletOf[i] != null ? `t${tupletOf[i]}` : Math.floor(onset / length);
      if (group.length && index !== groupIndex) close();
      groupIndex = index;
      group.push(el);
    });
    close();
  }
  repairBeams(measure);
}

/**
 * Número de grupo irregular de cada nota de una voz (null si no es de ninguno):
 * un grupo empieza en una marca `<tuplet type="start">` (o en la primera nota con
 * proporción) y acaba en `stop` o al juntar `actual` notas si no hay marcas.
 */
function tupletIds(elements) {
  const ids = [];
  let current = null;
  let count = 0;
  let next = 0;
  for (const el of elements) {
    const modification = el && child(el, "time-modification");
    if (!modification) {
      ids.push(null);
      current = null;
      continue;
    }
    const actual = Number(child(modification, "actual-notes")?.textContent) || 0;
    const starts = !!el.querySelector(':scope > notations > tuplet[type="start"]');
    if (current == null || starts || (!hasTupletMarks(el) && count >= actual)) {
      current = next++;
      count = 0;
    }
    ids.push(current);
    count++;
    if (el.querySelector(':scope > notations > tuplet[type="stop"]')) current = null;
  }
  return ids;
}

const hasTupletMarks = (el) => !!el.querySelector(":scope > notations > tuplet");

/**
 * Tras alargar una nota, gasta en su voz el relleno invisible del OMR que haya
 * detrás (hasta `amount` divisiones): era el hueco que dejó la figura mal leída,
 * así que el compás vuelve a durar lo que debe en vez de pasarse.
 */
function absorbPadding(lastEl, amount) {
  const measure = lastEl.closest("measure");
  const voice = voiceOf(lastEl);
  const singleVoice = !measure.querySelector(":scope > backup");
  let left = amount;
  for (let el = lastEl.nextElementSibling; el && left > 0;) {
    const next = el.nextElementSibling;
    const padding =
      (el.tagName === "forward" && (child(el, "voice") ? voiceOf(el) === voice : singleVoice)) ||
      (isHiddenRest(el) && voiceOf(el) === voice);
    if (padding) {
      const duration = child(el, "duration");
      const value = Number(duration.textContent);
      if (value <= left) {
        el.remove();
      } else {
        duration.textContent = String(value - left);
        el.querySelectorAll(":scope > type, :scope > dot").forEach((t) => t.remove());
      }
      left -= Math.min(value, left);
    }
    el = next;
  }
}

/** Multiplica las divisiones de la parte (y todas sus duraciones) por `factor`. */
export function rescaleDivisions(part, factor) {
  part
    .querySelectorAll("divisions, note > duration, backup > duration, forward > duration")
    .forEach((el) => {
      el.textContent = String(Number(el.textContent) * factor);
    });
}

/** Factor (potencia de 2) por el que hay que multiplicar las divisiones para poder escribir `quarters`. */
export function divisionsFactor(measure, quarters) {
  const divisions = Number(attributeAt(measure, "divisions")) || 1;
  let factor = 1;
  while (!Number.isInteger(quarters * divisions * factor) && factor < 1024) factor *= 2;
  return factor;
}

export const dottedQuarters = (type, dots) => NOTE_TYPES[type] * (2 - 1 / 2 ** dots);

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

/** Si cambiar a esa figura obliga a multiplicar las divisiones de toda la parte. */
export function durationNeedsRescale(noteEl, type, dots = 0) {
  return divisionsFactor(noteEl.closest("measure"), dottedQuarters(type, dots)) > 1;
}

/**
 * Cambia la figura (y los puntillos) de una nota o silencio, y de todo su acorde.
 * Devuelve false si no se puede (nota de un grupo irregular: su figura es la del grupo) o no cambia nada.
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
  const previousQuarters =
    Number(child(head, "duration")?.textContent || 0) /
    (Number(attributeAt(measure, "divisions")) || 1);
  const factor = divisionsFactor(measure, quarters);
  if (factor > 1) rescaleDivisions(measure.parentNode, factor);
  const divisions = Number(attributeAt(measure, "divisions"));
  const units = quarters * divisions;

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
  const grown = Math.round((quarters - previousQuarters) * divisions);
  if (grown > 0) absorbPadding(group.at(-1), grown);
  repairBeams(measure);
  autoBeam(measure);
  return true;
}

/**
 * Borra una nota, como Supr en MuseScore: una nota pasa a ser un silencio de la
 * misma duración (el compás sigue completo) y una nota de un acorde se quita del
 * acorde. Un silencio no se borra (devuelve false): para quitarlo con su tiempo,
 * `removeWithTime`. Devuelve el id de la nota que conviene seleccionar después.
 */
export function deleteNote(noteEl) {
  const measure = noteEl.closest("measure");
  const group = chordGroup(noteEl);
  let selectId = noteEl.getAttribute("id");

  if (child(noteEl, "grace") && group.length === 1) {
    // Una nota de adorno no ocupa tiempo: se quita sin dejar silencio.
    let next = noteEl.nextElementSibling;
    while (next && (next.tagName !== "note" || child(next, "chord"))) {
      next = next.nextElementSibling;
    }
    noteEl.remove();
    repairBeams(measure);
    refreshAccidentals(measure);
    return next?.getAttribute("id") ?? null;
  }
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
    for (const tag of ["pitch", "accidental", "stem", "notehead", "tie", "beam", "lyric"]) {
      noteEl.querySelectorAll(`:scope > ${tag}`).forEach((el) => el.remove());
    }
    // De las notaciones solo se queda el corchete del grupo irregular (si lo hay).
    const notations = child(noteEl, "notations");
    if (notations) {
      [...notations.children].filter((el) => el.tagName !== "tuplet").forEach((el) => el.remove());
      if (notations.children.length === 0) notations.remove();
    }
    insertInOrder(noteEl, element(noteEl, "rest"));
  } else {
    return false;
  }
  repairBeams(measure);
  refreshAccidentals(measure);
  return selectId;
}

/**
 * Si justo después de los elementos de la voz que acaban en `lastEl` hay un
 * <backup> (vuelta atrás para escribir otra voz), le suma `delta` divisiones: al
 * alargar o acortar una voz, las demás tienen que seguir empezando en su sitio.
 */
export function adjustFollowingBackup(lastEl, delta) {
  const voice = voiceOf(lastEl);
  let next = lastEl.nextElementSibling;
  while (next?.tagName === "note" && voiceOf(next) === voice) next = next.nextElementSibling;
  const duration = next?.tagName === "backup" ? child(next, "duration") : null;
  if (!duration) return;
  const value = Number(duration.textContent) + delta;
  if (value > 0) duration.textContent = String(value);
  else next.remove();
}

/**
 * Quita una nota o un silencio con su tiempo (Ctrl+Supr en MuseScore): el acorde
 * entero desaparece y lo que venía detrás se adelanta. Devuelve el id de la nota
 * que conviene seleccionar después (la siguiente de la voz o la anterior).
 */
export function removeWithTime(noteEl) {
  const measure = noteEl.closest("measure");
  const group = chordGroup(noteEl);
  const voice = voiceOf(group[0]);
  const duration = Number(child(group[0], "duration")?.textContent || 0);
  const sameVoice = (el) => el?.tagName === "note" && !child(el, "chord") && voiceOf(el) === voice;
  let neighbour = group.at(-1).nextElementSibling;
  while (neighbour && !sameVoice(neighbour)) neighbour = neighbour.nextElementSibling;
  if (!neighbour) {
    neighbour = group[0].previousElementSibling;
    while (neighbour && !sameVoice(neighbour)) neighbour = neighbour.previousElementSibling;
  }
  adjustFollowingBackup(group.at(-1), -duration);
  group.forEach((n) => n.remove());
  repairBeams(measure);
  autoBeam(measure);
  refreshAccidentals(measure);
  return neighbour?.getAttribute("id") ?? null;
}

/** Nota anterior (`-1`) o siguiente (`1`) a `noteEl`, sin contar las de acorde. */
export function adjacentNote(noteEl, direction) {
  const notes = [...noteEl.ownerDocument.querySelectorAll("note")].filter(
    (n) => n === noteEl || !child(n, "chord")
  );
  return notes[notes.indexOf(noteEl) + direction] || null;
}

/** Nota del acorde de `noteEl` justo por encima (`1`) o por debajo (`-1`), o null. */
export function chordNeighbour(noteEl, direction) {
  const sorted = chordGroup(noteEl)
    .filter((n) => child(n, "pitch"))
    .sort((a, b) => midiOf(a) - midiOf(b));
  const index = sorted.indexOf(noteEl);
  return index < 0 ? null : sorted[index + direction] || null;
}

const STEPS = "CDEFGAB";

/**
 * Sube o baja `delta` grados de la escala (Alt+Mayús+↑↓ en MuseScore): cambia el
 * nombre de la nota y le pone la alteración de la armadura.
 */
export function stepDiatonic(noteEl, delta) {
  const pitch = child(noteEl, "pitch");
  if (!pitch || !delta) return false;
  const index = STEPS.indexOf(child(pitch, "step").textContent) + delta;
  const step = STEPS[((index % 7) + 7) % 7];
  const octave = Number(child(pitch, "octave").textContent) + Math.floor(index / 7);
  const measure = noteEl.closest("measure");
  writePitch(pitch, step, keyAlter(step, fifthsAt(measure)), octave);
  refreshAccidentals(measure);
  return true;
}

/**
 * Cambia la nota por su enarmónica (J en MuseScore): Do♯ ↔ Re♭, Mi ↔ Fa♭…
 * Se prueba el nombre de arriba y el de abajo y se prefiere el que lleve como
 * mucho una alteración. Devuelve false si es un silencio.
 */
export function respellNote(noteEl) {
  const pitch = child(noteEl, "pitch");
  if (!pitch) return false;
  const midi = midiOf(noteEl);
  const index = STEPS.indexOf(child(pitch, "step").textContent);
  const candidates = [1, -1].map((delta) => {
    const i = index + delta;
    const step = STEPS[((i % 7) + 7) % 7];
    const octave = Number(child(pitch, "octave").textContent) + Math.floor(i / 7);
    return { step, octave, alter: midi - midiOfPitch(step, 0, octave) };
  });
  const best =
    candidates.find((c) => Math.abs(c.alter) <= 1) ||
    candidates.find((c) => Math.abs(c.alter) <= 2);
  if (!best) return false;
  writePitch(pitch, best.step, best.alter, best.octave);
  refreshAccidentals(noteEl.closest("measure"));
  return true;
}

/** Alteración que le da la armadura a la nota (para quitarle una alteración puesta a mano). */
export function keyAlterOf(noteEl) {
  const step = noteEl.querySelector("pitch > step")?.textContent;
  return step ? keyAlter(step, fifthsAt(noteEl.closest("measure"))) : 0;
}

// ---------------------------------------------------------------- ligaduras

/** Principal del siguiente acorde (o silencio) de la misma voz, aunque esté en el compás siguiente. */
export function nextInVoice(noteEl) {
  const head = chordGroup(noteEl)[0];
  const voice = voiceOf(head);
  const isEvent = (el) =>
    el.tagName === "note" && !child(el, "chord") && !child(el, "grace") && voiceOf(el) === voice;
  for (let el = head.nextElementSibling; el; el = el.nextElementSibling) {
    if (isEvent(el)) return el;
  }
  const measures = measuresOf(head.closest("part"));
  const next = measures[measures.indexOf(head.closest("measure")) + 1];
  return next ? [...next.children].find(isEvent) || null : null;
}

/** Nota del acorde siguiente con la misma altura que `noteEl` (a la que se puede ligar), o null. */
export function tieTarget(noteEl) {
  const midi = midiOf(noteEl);
  const next = midi == null ? null : nextInVoice(noteEl);
  return next ? chordGroup(next).find((n) => midiOf(n) === midi) || null : null;
}

/** La nota empieza una ligadura. */
export const hasTieStart = (noteEl) => !!noteEl.querySelector(':scope > tie[type="start"]');

/** Pone (o quita, con `on = false`) la marca de ligadura `type` ("start"/"stop") en una nota. */
function markTie(noteEl, type, on) {
  noteEl.querySelectorAll(`:scope > tie[type="${type}"]`).forEach((el) => el.remove());
  const notations = child(noteEl, "notations");
  notations?.querySelectorAll(`:scope > tied[type="${type}"]`).forEach((el) => el.remove());
  if (on) {
    const tie = element(noteEl, "tie");
    tie.setAttribute("type", type);
    insertInOrder(noteEl, tie);
    let target = notations;
    if (!target) {
      target = element(noteEl, "notations");
      insertInOrder(noteEl, target);
    }
    const tied = element(noteEl, "tied");
    tied.setAttribute("type", type);
    target.appendChild(tied);
  } else if (notations && !notations.children.length) {
    notations.remove();
  }
}

/** Liga `from` con `to` (la siguiente nota de la misma altura). */
export function addTie(from, to) {
  markTie(from, "start", true);
  markTie(to, "stop", true);
  refreshAccidentals(to.closest("measure"));
}

/**
 * Pone o quita la ligadura de una nota con la siguiente de la misma altura (T en
 * MuseScore). Puede tocar el compás siguiente. Devuelve false si no hay con qué ligar.
 */
export function toggleTie(noteEl) {
  const target = tieTarget(noteEl);
  if (hasTieStart(noteEl)) {
    markTie(noteEl, "start", false);
    if (target) {
      markTie(target, "stop", false);
      refreshAccidentals(target.closest("measure"));
    }
    return true;
  }
  if (!target) return false;
  addTie(noteEl, target);
  return true;
}

// Nombres de los grupos irregulares habituales (actual:normal).
const TUPLET_NAMES = {
  "2:3": "dosillo",
  "3:2": "tresillo",
  "4:3": "cuatrillo",
  "5:4": "quintillo",
  "6:4": "seisillo",
  "7:4": "septillo",
  "9:8": "nonillo",
};

/** Texto corto de una <note>: compás, altura y figura (p. ej. "compás 3 · F♯4 · negra"). */
export function describeNote(noteEl) {
  const measure = noteEl.closest("measure")?.getAttribute("number");
  const pitch = noteEl.querySelector("pitch");
  const accidental = { 1: "♯", "-1": "♭" }[pitch?.querySelector("alter")?.textContent] || "";
  const name = pitch
    ? `${pitch.querySelector("step").textContent}${accidental}${pitch.querySelector("octave").textContent}`
    : isHiddenRest(noteEl)
      ? "relleno invisible del OMR"
      : "silencio";
  const type = noteEl.querySelector("type")?.textContent;
  const dots = noteEl.querySelectorAll(":scope > dot").length;
  let figure = `${TYPE_NAMES[type] || type || ""}${dots ? " con puntillo" : ""}`;
  const modification = child(noteEl, "time-modification");
  if (modification) {
    const actual = child(modification, "actual-notes")?.textContent;
    const normal = child(modification, "normal-notes")?.textContent;
    figure += ` de ${TUPLET_NAMES[`${actual}:${normal}`] || `grupo ${actual}:${normal}`}`;
  }
  if (child(noteEl, "grace")) figure = `nota de adorno (${figure})`;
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
export const measuresOf = (part) => [...part.querySelectorAll(":scope > measure")];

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
  return [...measure.children].filter((el) => el.tagName === "forward" || isHiddenRest(el));
}

/** Duración del relleno de un compás, en divisiones. */
export function measurePadding(measure) {
  return paddingElements(measure).reduce(
    (total, el) => total + Number(child(el, "duration")?.textContent || 0),
    0
  );
}

/** Número con hasta dos decimales y coma decimal ("2,5"). */
export const formatNumber = (value) => String(Math.round(value * 100) / 100).replace(".", ",");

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
 * Firma del contenido musical de cada compás (en todas las partes), por número:
 * alturas, figuras, silencios y relleno, con las duraciones en negras para que
 * no cambie al multiplicarse las divisiones. Sirve para saber qué compases ha
 * corregido el usuario respecto a lo que se abrió.
 */
export function measureSignatures(xmlDoc) {
  const signatures = new Map();
  for (const part of xmlDoc.querySelectorAll("part")) {
    for (const measure of measuresOf(part)) {
      const divisions = Number(attributeAt(measure, "divisions")) || 1;
      const quarters = (el) => Number(child(el, "duration")?.textContent || 0) / divisions;
      const items = [...measure.children].map((el) => {
        if (el.tagName === "backup" || el.tagName === "forward")
          return `${el.tagName}:${quarters(el)}`;
        if (el.tagName !== "note") return "";
        const pitch = child(el, "pitch");
        const name = pitch
          ? `${child(pitch, "step").textContent}${child(pitch, "alter")?.textContent || ""}${child(pitch, "octave").textContent}`
          : isHiddenRest(el)
            ? "hidden"
            : "r";
        return [
          child(el, "chord") ? "+" : "",
          name,
          quarters(el),
          child(el, "type")?.textContent || "",
          el.querySelectorAll(":scope > dot").length,
          voiceOf(el),
          el.querySelector(':scope > tie[type="start"]') ? "~" : "",
        ].join(":");
      });
      const number = measure.getAttribute("number");
      const previous = signatures.get(number);
      const signature = items.filter(Boolean).join(" ");
      signatures.set(number, previous == null ? signature : `${previous} | ${signature}`);
    }
  }
  return signatures;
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
