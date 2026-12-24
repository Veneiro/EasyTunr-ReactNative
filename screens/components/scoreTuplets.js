/**
 * Grupos irregulares (tresillos, dosillos, quintillos…).
 *
 * En MusicXML, cada nota de un tresillo lleva su duración real (`<duration>`, un
 * tercio de la figura normal ×2), la figura que se dibuja (`<type>`, p. ej.
 * corchea), la proporción (`<time-modification>`: 3 en el tiempo de 2) y, en la
 * primera y la última, `<notations><tuplet>` para el corchete y el número.
 *
 * Hay dos maneras de llegar a un tresillo, y las dos hacen falta:
 * - **Convertir** (Ctrl+3, como en MuseScore): una nota se parte en un tresillo de
 *   la figura siguiente; la primera conserva la altura y las demás son silencios.
 * - **Agrupar** (el error típico del OMR): tres corcheas leídas sin tresillo
 *   hacen que el compás se pase; agruparlas les da la proporción 3:2 sin
 *   cambiar las notas.
 * Y dos maneras de quitarlo: **separar** (las notas vuelven a su duración normal,
 * cuando el OMR vio un tresillo que no había) o **fundir** en una sola figura.
 *
 * Como scoreModel.js, solo toca el DOM del MusicXML y devuelve false (o un
 * motivo con `{ reason }`) si no se puede.
 */
import { measureEvents, trimPadding } from "./scoreInput";
import {
  adjustFollowingBackup,
  attributeAt,
  autoBeam,
  child,
  chordGroup,
  dottedQuarters,
  element,
  insertInOrder,
  nextNoteId,
  NOTE_TYPES,
  repairBeams,
  rescaleDivisions,
  voiceOf,
} from "./scoreModel";

/** Grupos de la paleta: cuántas notas (`actual`) en el tiempo de cuántas (`normal`). */
export const TUPLETS = {
  2: { normal: 3, label: "Dosillo" },
  3: { normal: 2, label: "Tresillo" },
  4: { normal: 3, label: "Cuatrillo" },
  5: { normal: 4, label: "Quintillo" },
  6: { normal: 4, label: "Seisillo" },
  7: { normal: 4, label: "Septillo" },
  9: { normal: 8, label: "Nonillo" },
};

/** Proporción pedida: la de la paleta o una a medida (`normal`), validada. */
function ratioSpec(actual, normal) {
  const n = Number(normal ?? TUPLETS[actual]?.normal);
  const a = Number(actual);
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(n) ||
    a < 2 ||
    a > 16 ||
    n < 1 ||
    n > 16 ||
    a === n
  ) {
    return null;
  }
  return { normal: n, label: tupletName(a, n) };
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const divisionsAt = (measure) => Number(attributeAt(measure, "divisions")) || 1;
const durationOf = (el) => Number(child(el, "duration")?.textContent || 0);

/** Nombre del grupo («Tresillo», «Grupo 4:5»…). */
export function tupletName(actual, normal) {
  const known = TUPLETS[actual];
  return known && known.normal === normal ? known.label : `Grupo ${actual}:${normal}`;
}

/** Proporción de la nota (`{ actual, normal }`) si es de un grupo irregular, o null. */
export function tupletRatio(noteEl) {
  const modification = child(noteEl, "time-modification");
  if (!modification) return null;
  return {
    actual: Number(child(modification, "actual-notes")?.textContent) || 0,
    normal: Number(child(modification, "normal-notes")?.textContent) || 0,
  };
}

/** Figura con puntillos que dura `quarters` negras: `{ type, dots }`, o null. */
function dottedTypeFor(quarters) {
  for (const dots of [0, 1, 2]) {
    const type = Object.keys(NOTE_TYPES).find(
      (t) => Math.abs(dottedQuarters(t, dots) - quarters) < 1e-9
    );
    if (type) return { type, dots };
  }
  return null;
}

/**
 * Multiplica las divisiones de la parte si hace falta para que `units` se pueda
 * dividir entre `parts`. Devuelve el factor aplicado.
 */
function ensureDivisible(measure, units, parts) {
  const factor = parts / gcd(units, parts);
  if (factor > 1) rescaleDivisions(measure.parentNode, factor);
  return factor;
}

/** Pone en `n` la duración, la figura (sin puntillos) y la proporción del grupo. */
function shapeMember(n, { units, type, dots = 0, actual, normal }) {
  child(n, "duration").textContent = String(units);
  let typeEl = child(n, "type");
  if (!typeEl) {
    typeEl = element(n, "type");
    insertInOrder(n, typeEl);
  }
  typeEl.textContent = type;
  n.querySelectorAll(":scope > dot").forEach((d) => d.remove());
  for (let i = 0; i < dots; i++) insertInOrder(n, element(n, "dot"));
  child(n, "time-modification")?.remove();
  const modification = element(n, "time-modification");
  modification.append(element(n, "actual-notes", actual), element(n, "normal-notes", normal));
  insertInOrder(n, modification);
  child(n, "rest")?.removeAttribute("measure");
}

/** Marca el principio (`start`) o el final (`stop`) del grupo en la nota. */
function markTuplet(n, type) {
  let notations = child(n, "notations");
  if (!notations) {
    notations = element(n, "notations");
    insertInOrder(n, notations);
  }
  const tuplet = element(n, "tuplet");
  tuplet.setAttribute("type", type);
  tuplet.setAttribute("number", "1");
  if (type === "start") tuplet.setAttribute("bracket", "yes");
  // <tuplet> va detrás de <tied> y <slur> y delante del resto (orden del esquema).
  const before = [...notations.children].find((c) => !["tied", "slur"].includes(c.tagName));
  notations.insertBefore(tuplet, before || null);
}

/** Quita de la nota la proporción y las marcas de grupo (y <notations> si se queda vacío). */
function unshapeMember(n) {
  child(n, "time-modification")?.remove();
  n.querySelectorAll(":scope > notations > tuplet").forEach((t) => t.remove());
  const notations = child(n, "notations");
  if (notations && notations.children.length === 0) notations.remove();
}

/** Eventos (principal de cada acorde o silencio) de la voz de `head` en su compás. */
const voiceEventsOf = (head) =>
  measureEvents(head.closest("measure")).filter(
    (e) => e.el.tagName === "note" && e.voice === voiceOf(head)
  );

/**
 * Notas principales del grupo irregular de `noteEl`, en orden, o [] si no es de
 * un grupo. Se usan las marcas de principio y final; si el OMR no las puso, se
 * agrupan de `actual` en `actual` las seguidas con la misma proporción.
 */
export function tupletMembers(noteEl) {
  const head = chordGroup(noteEl)[0];
  const ratio = tupletRatio(head);
  if (!ratio) return [];
  const events = voiceEventsOf(head).map((e) => e.el);
  const same = (el) => {
    const r = tupletRatio(el);
    return r && r.actual === ratio.actual && r.normal === ratio.normal;
  };
  const index = events.indexOf(head);
  let first = index;
  while (first > 0 && same(events[first - 1])) first--;
  const run = [];
  for (let i = first; i < events.length && same(events[i]); i++) run.push(events[i]);
  const hasMark = (el, type) => !!el.querySelector(`:scope > notations > tuplet[type="${type}"]`);
  if (run.some((el) => hasMark(el, "start"))) {
    const groups = [];
    for (const el of run) {
      if (hasMark(el, "start") || !groups.length) groups.push([]);
      groups.at(-1).push(el);
      if (hasMark(el, "stop")) groups.push([]);
    }
    return groups.find((group) => group.includes(head)) || [];
  }
  const position = run.indexOf(head);
  const start = position - (position % ratio.actual);
  return run.slice(start, start + ratio.actual);
}

/**
 * Convierte la nota (o silencio) en un grupo de `actual` en el tiempo de `normal`
 * (por defecto, el de la paleta; Ctrl+3 en MuseScore):
 * la primera conserva la altura (y el acorde) y las demás son silencios, todas
 * de la figura que toca (tresillo de negra → tres corcheas). Devuelve el id de
 * la primera nota o `{ reason }`.
 */
export function makeTuplet(noteEl, actual, normal) {
  const spec = ratioSpec(actual, normal);
  if (!spec) return { reason: "Grupo no admitido." };
  const group = chordGroup(noteEl);
  const head = group[0];
  if (child(head, "time-modification")) {
    return { reason: "La nota ya es de un grupo irregular: quítalo antes." };
  }
  if (child(head, "grace")) return { reason: "Las notas de adorno no se pueden agrupar." };
  const measure = head.closest("measure");
  const quarters = durationOf(head) / divisionsAt(measure);
  const figure = quarters ? dottedTypeFor(quarters / spec.normal) : null;
  if (!figure) {
    return {
      reason: `Esa figura no se puede partir en un ${spec.label.toLowerCase()}.`,
    };
  }
  ensureDivisible(measure, durationOf(head), actual);
  const units = durationOf(head) / actual;
  const shape = { units, ...figure, actual, normal: spec.normal };
  for (const n of group) {
    shapeMember(n, shape);
    // Las ligaduras y las barras de la nota larga ya no valen.
    n.querySelectorAll(":scope > tie, :scope > beam, :scope > notations > tied").forEach((el) =>
      el.remove()
    );
  }
  markTuplet(head, "start");
  const voice = child(head, "voice")?.textContent;
  const staff = child(head, "staff")?.textContent;
  let last = group.at(-1);
  for (let i = 1; i < actual; i++) {
    const rest = element(head, "note");
    rest.setAttribute("id", nextNoteId(head.ownerDocument));
    rest.append(element(head, "rest"), element(head, "duration", units));
    if (voice) insertInOrder(rest, element(head, "voice", voice));
    if (staff) insertInOrder(rest, element(head, "staff", staff));
    shapeMember(rest, shape);
    if (i === actual - 1) markTuplet(rest, "stop");
    last.after(rest);
    last = rest;
  }
  const notations = child(head, "notations");
  if (notations && notations.children.length === 0) notations.remove();
  repairBeams(measure);
  autoBeam(measure);
  return head.getAttribute("id");
}

/**
 * Agrupa la nota y las `actual - 1` siguientes de su voz en un grupo de
 * `actual` en el tiempo de `normal` (el OMR leyó tres corcheas sin tresillo y el compás se pasa). Las
 * notas no cambian; su duración real pasa a ser la del grupo. Tienen que ser de
 * la misma figura, sin puntillo y estar en el mismo compás. Devuelve el id de la
 * primera o `{ reason }`.
 */
export function groupAsTuplet(noteEl, actual, normal) {
  const spec = ratioSpec(actual, normal);
  if (!spec) return { reason: "Grupo no admitido." };
  const head = chordGroup(noteEl)[0];
  const events = voiceEventsOf(head).map((e) => e.el);
  const index = events.indexOf(head);
  const members = events.slice(index, index + actual);
  const type = child(head, "type")?.textContent;
  if (members.length < actual) {
    return { reason: `Hacen falta ${actual} notas seguidas en el compás desde la seleccionada.` };
  }
  const valid = members.every(
    (el) =>
      !child(el, "time-modification") &&
      el.getAttribute("print-object") !== "no" &&
      child(el, "type")?.textContent === type &&
      !el.querySelector(":scope > dot")
  );
  if (!type || !(type in NOTE_TYPES) || !valid) {
    return {
      reason: `Las ${actual} notas tienen que ser de la misma figura, sin puntillo ni grupo.`,
    };
  }
  const measure = head.closest("measure");
  // Cada una pasa a durar normal/actual de su figura.
  const written = Math.round(NOTE_TYPES[type] * divisionsAt(measure));
  if (!written) return { reason: "Esas notas no tienen duración." };
  const factor = ensureDivisible(measure, written * spec.normal, actual);
  const units = (written * factor * spec.normal) / actual;
  members.forEach((el, i) => {
    for (const n of chordGroup(el)) {
      shapeMember(n, { units, type, actual, normal: spec.normal });
      // Las barras que leyó el OMR pueden unirlas con notas de fuera: se rehacen.
      n.querySelectorAll(":scope > beam").forEach((b) => b.remove());
    }
    if (i === 0) markTuplet(el, "start");
    if (i === actual - 1) markTuplet(el, "stop");
  });
  repairBeams(measure);
  autoBeam(measure);
  return head.getAttribute("id");
}

/**
 * Separa el grupo de la nota: las notas siguen ahí pero vuelven a durar lo que
 * dice su figura (el OMR vio un tresillo donde no lo había). Devuelve el id de
 * la primera o false.
 */
export function ungroupTuplet(noteEl) {
  const members = tupletMembers(noteEl);
  if (!members.length) return false;
  const measure = members[0].closest("measure");
  for (const el of members) {
    for (const n of chordGroup(el)) {
      const type = child(n, "type")?.textContent;
      const dots = n.querySelectorAll(":scope > dot").length;
      unshapeMember(n);
      if (type in NOTE_TYPES) {
        child(n, "duration").textContent = String(
          Math.round(dottedQuarters(type, dots) * divisionsAt(measure))
        );
      }
    }
  }
  // Las notas ahora duran más: el relleno invisible que sobre se quita.
  trimPadding(measure);
  repairBeams(measure);
  autoBeam(measure);
  return members[0].getAttribute("id");
}

/**
 * Funde el grupo en una sola figura que dura lo mismo (lo que hace MuseScore al
 * borrar un tresillo, pero conservando la altura de la primera nota). Devuelve el
 * id de la nota que queda, false si no es un grupo o `{ reason }`.
 */
export function mergeTuplet(noteEl) {
  const members = tupletMembers(noteEl);
  if (!members.length) return false;
  const measure = members[0].closest("measure");
  const total = members.reduce((sum, el) => sum + durationOf(el), 0);
  const figure = dottedTypeFor(total / divisionsAt(measure));
  if (!figure) return { reason: "El grupo no dura lo mismo que una figura normal." };
  const [first, ...rest] = members;
  for (const n of chordGroup(first)) {
    unshapeMember(n);
    child(n, "duration").textContent = String(total);
    child(n, "type").textContent = figure.type;
    n.querySelectorAll(":scope > dot, :scope > beam").forEach((d) => d.remove());
    for (let i = 0; i < figure.dots; i++) insertInOrder(n, element(n, "dot"));
  }
  for (const el of rest) chordGroup(el).forEach((n) => n.remove());
  repairBeams(measure);
  autoBeam(measure);
  return first.getAttribute("id");
}

/**
 * Quita el grupo con su tiempo (Ctrl+Supr en una de sus notas): lo que viene
 * detrás se adelanta. Devuelve el id de la nota que seleccionar o false.
 */
export function removeTupletWithTime(noteEl) {
  const members = tupletMembers(noteEl);
  if (!members.length) return false;
  const measure = members[0].closest("measure");
  const total = members.reduce((sum, el) => sum + durationOf(el), 0);
  const voice = voiceOf(members[0]);
  let next = members.at(-1).nextElementSibling;
  while (next && !(next.tagName === "note" && !child(next, "chord") && voiceOf(next) === voice)) {
    next = next.nextElementSibling;
  }
  adjustFollowingBackup(chordGroup(members.at(-1)).at(-1), -total);
  members.forEach((el) => chordGroup(el).forEach((n) => n.remove()));
  repairBeams(measure);
  autoBeam(measure);
  return next?.getAttribute("id") ?? null;
}

/** Si todas las notas del grupo de `noteEl` son silencios (entonces Supr lo funde en uno). */
export const tupletIsRests = (noteEl) => {
  const members = tupletMembers(noteEl);
  return members.length > 0 && members.every((el) => !child(el, "pitch"));
};
