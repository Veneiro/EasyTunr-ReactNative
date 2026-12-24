/**
 * Copiar y pegar compases (Ctrl+C / Ctrl+V y R de MuseScore). Sirve para lo que
 * más se repite al corregir un OMR: un compás bien leído igual a otro que salió
 * mal, o un compás vacío que tenía que repetir el anterior.
 *
 * Se copia el contenido musical (notas, silencios, vueltas atrás de las voces e
 * indicaciones), no los cambios de clave/armadura/compás ni las barras. Al pegar,
 * las duraciones se pasan a las divisiones del compás de destino (multiplicando
 * las de su parte si hace falta).
 */
import {
  attributeAt,
  autoBeam,
  measuresOf,
  nextNoteId,
  refreshAccidentals,
  repairBeams,
  rescaleDivisions,
} from "./scoreModel";

const CONTENT = new Set(["note", "backup", "forward", "direction"]);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const divisionsAt = (measure) => Number(attributeAt(measure, "divisions")) || 1;

/** Copia el contenido del compás: `{ number, divisions, nodes }` (nodos clonados). */
export function copyMeasure(measure) {
  return {
    number: measure.getAttribute("number"),
    divisions: divisionsAt(measure),
    nodes: [...measure.children]
      .filter((el) => CONTENT.has(el.tagName))
      .map((el) => el.cloneNode(true)),
  };
}

/**
 * Sustituye el contenido del compás por el copiado (`clip`, de `copyMeasure`).
 * Devuelve true o false si el portapapeles está vacío.
 */
export function pasteMeasure(measure, clip) {
  if (!clip?.nodes?.length) return false;
  const doc = measure.ownerDocument;
  let target = divisionsAt(measure);
  const common = (clip.divisions * target) / gcd(clip.divisions, target);
  if (common !== target) {
    rescaleDivisions(measure.parentNode, common / target);
    target = common;
  }
  const factor = target / clip.divisions;
  [...measure.children].filter((el) => CONTENT.has(el.tagName)).forEach((el) => el.remove());
  const barline = measure.querySelector(':scope > barline[location="right"]');
  for (const source of clip.nodes) {
    const el = doc.importNode(source, true);
    el.querySelectorAll(":scope > duration").forEach((d) => {
      d.textContent = String(Number(d.textContent) * factor);
    });
    if (el.tagName === "note") el.setAttribute("id", nextNoteId(doc));
    measure.insertBefore(el, barline);
  }
  repairBeams(measure);
  autoBeam(measure);
  refreshAccidentals(measure);
  return true;
}

/**
 * Repite el compás en el siguiente (R en MuseScore, con un compás seleccionado).
 * Devuelve el número del compás de destino o false si no hay siguiente.
 */
export function repeatMeasure(measure) {
  const next = measuresOf(measure.parentNode)[measuresOf(measure.parentNode).indexOf(measure) + 1];
  if (!next) return false;
  pasteMeasure(next, copyMeasure(measure));
  return next.getAttribute("number");
}
