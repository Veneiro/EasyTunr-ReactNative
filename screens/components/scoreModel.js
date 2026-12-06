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
  // La alteración escrita ya no corresponde: Verovio la deduce de la armadura.
  noteEl.querySelector("accidental")?.remove();
  return true;
}

/** Texto corto de una <note>: compás, altura y figura (p. ej. "compás 3 · F♯4 · quarter"). */
export function describeNote(noteEl) {
  const measure = noteEl.closest("measure")?.getAttribute("number");
  const pitch = noteEl.querySelector("pitch");
  const accidental = { 1: "♯", "-1": "♭" }[pitch?.querySelector("alter")?.textContent] || "";
  const name = pitch
    ? `${pitch.querySelector("step").textContent}${accidental}${pitch.querySelector("octave").textContent}`
    : "silencio";
  return `compás ${measure} · ${name} · ${noteEl.querySelector("type")?.textContent || ""}`;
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
