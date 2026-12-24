/**
 * Agrupación de las barras de unión (la paleta «Propiedades de barra» de
 * MuseScore): el OMR a veces une corcheas que van sueltas o separa las que van
 * unidas, y eso cambia cómo se lee el ritmo.
 *
 * - `breakBeam`: empieza un grupo nuevo en la nota (corta la barra a su izquierda).
 * - `joinBeam`: une la nota al grupo de la anterior.
 * - `removeBeam`: deja la nota sin barra (con su corchete).
 * - `resetBeams`: vuelve a la agrupación automática del compás.
 *
 * Las notas que se quedan sueltas a propósito llevan el atributo interno
 * `NO_BEAM` para que la barra automática (`autoBeam`, que se ejecuta tras cada
 * edición) no las vuelva a unir. Devuelven false si no hay cambio.
 */
import {
  autoBeam,
  BEAM_LEVELS,
  child,
  chordGroup,
  NO_BEAM,
  repairBeams,
  voiceOf,
  writeBeams,
} from "./scoreModel";

/** Si la nota puede llevar barra (corchea o menor, no de adorno). */
const beamable = (el) =>
  !!el && !child(el, "grace") && !!BEAM_LEVELS[child(el, "type")?.textContent];

/** Notas principales (sin las de acorde ni las de adorno) de la voz de `head` en su compás. */
function voiceNotes(head) {
  const voice = voiceOf(head);
  return [...head.closest("measure").querySelectorAll(":scope > note")].filter(
    (n) => !child(n, "chord") && !child(n, "grace") && voiceOf(n) === voice
  );
}

/** Barra de nivel 1 de la nota, o null. */
const firstBeam = (el) =>
  [...el.querySelectorAll(":scope > beam")].find(
    (b) => (b.getAttribute("number") || "1") === "1"
  ) || null;

/** Grupo de barras (notas principales en orden) en el que está `head`, o [head]. */
export function beamGroup(head) {
  const notes = voiceNotes(head);
  const index = notes.indexOf(head);
  if (!firstBeam(head)) return [head];
  let start = index;
  while (start > 0 && firstBeam(notes[start])?.textContent !== "begin") {
    if (!firstBeam(notes[start - 1])) break;
    start--;
  }
  let end = index;
  while (end < notes.length - 1 && firstBeam(notes[end])?.textContent !== "end") {
    if (!firstBeam(notes[end + 1])) break;
    end++;
  }
  return notes.slice(start, end + 1);
}

/** Quita las barras de las notas y les pone la marca de «sin barra» a las que se quedan solas. */
function rewrite(groups, measure) {
  for (const group of groups) {
    for (const n of group) n.querySelectorAll(":scope > beam").forEach((b) => b.remove());
    if (group.length >= 2) {
      group.forEach((n) => n.removeAttribute(NO_BEAM));
      writeBeams(group);
    } else if (group.length === 1 && beamable(group[0])) {
      group[0].setAttribute(NO_BEAM, "");
    }
  }
  repairBeams(measure);
}

/** Corta la barra a la izquierda de la nota: empieza un grupo nuevo. */
export function breakBeam(noteEl) {
  const head = chordGroup(noteEl)[0];
  if (!beamable(head)) return false;
  const group = beamGroup(head);
  const index = group.indexOf(head);
  if (index <= 0) return false;
  rewrite([group.slice(0, index), group.slice(index)], head.closest("measure"));
  return true;
}

/** Une la nota al grupo de la anterior de su voz (y lo que la sigue en su grupo). */
export function joinBeam(noteEl) {
  const head = chordGroup(noteEl)[0];
  if (!beamable(head)) return false;
  const notes = voiceNotes(head);
  const previous = notes[notes.indexOf(head) - 1];
  if (!beamable(previous)) return false;
  const before = beamGroup(previous);
  if (before.includes(head)) return false;
  const after = beamGroup(head);
  rewrite([[...before, ...after]], head.closest("measure"));
  return true;
}

/** Deja la nota sin barra: el grupo se parte a los dos lados. */
export function removeBeam(noteEl) {
  const head = chordGroup(noteEl)[0];
  if (!beamable(head)) return false;
  const group = beamGroup(head);
  if (group.length === 1 && head.hasAttribute(NO_BEAM)) return false;
  const index = group.indexOf(head);
  rewrite([group.slice(0, index), [head], group.slice(index + 1)], head.closest("measure"));
  return true;
}

/** Vuelve a la agrupación automática (por partes del compás) en la voz de la nota. */
export function resetBeams(noteEl) {
  const head = chordGroup(noteEl)[0];
  const measure = head.closest("measure");
  const notes = voiceNotes(head);
  const before = notes.map((n) => n.querySelector(":scope > beam")?.textContent || "").join();
  const marked = notes.some((n) => n.hasAttribute(NO_BEAM));
  for (const n of notes) {
    n.removeAttribute(NO_BEAM);
    n.querySelectorAll(":scope > beam").forEach((b) => b.remove());
  }
  autoBeam(measure);
  const after = notes.map((n) => n.querySelector(":scope > beam")?.textContent || "").join();
  return marked || before !== after;
}

/** Estado de la barra de la nota para la paleta: "none", "start", "middle" o null. */
export function beamState(noteEl) {
  const head = chordGroup(noteEl)[0];
  if (!beamable(head)) return null;
  const beam = firstBeam(head);
  if (!beam) return "none";
  return beam.textContent === "begin" ? "start" : "middle";
}
