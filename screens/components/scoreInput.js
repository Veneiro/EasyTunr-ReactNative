/**
 * Modo de escritura de notas, como el "note input" de MuseScore.
 *
 * Hay un cursor en un punto del tiempo de una voz (compás + inicio). Al escribir
 * una nota o un silencio con la figura elegida:
 * - en modo normal se sobrescribe lo que haya desde el cursor (lo que sobra del
 *   último elemento pisado queda como silencio) y el cursor avanza;
 * - en modo inserción (Ctrl+I) la nota se mete delante y el compás se alarga.
 * El relleno invisible del OMR (<forward> y silencios ocultos) se sobrescribe
 * igual que cualquier silencio: es justo donde suelen faltar notas.
 *
 * Diferencia con MuseScore: una nota que no cabe en el compás no se parte con una
 * ligadura hacia el siguiente, se rechaza con un aviso (para no tocar compases
 * que el usuario no está corrigiendo).
 *
 * El cursor es `{ part, measure, voice, onset }`: índices de parte y de compás,
 * voz de MusicXML y momento de inicio en negras (no en divisiones, que pueden
 * cambiar al escribir figuras más cortas). Así sigue valiendo tras deshacer.
 */
import {
  NOTE_TYPES,
  adjustFollowingBackup,
  attributeAt,
  autoBeam,
  child,
  chordGroup,
  divisionsFactor,
  dottedQuarters,
  element,
  fifthsAt,
  formatNumber,
  insertInOrder,
  isHiddenRest,
  keyAlter,
  measuresOf,
  midiOf,
  midiOfPitch,
  nearestOctave,
  nextNoteId,
  refreshAccidentals,
  repairBeams,
  rescaleDivisions,
  timeAt,
  voiceOf,
  writePitch,
} from "./scoreModel";

const STEPS = "CDEFGAB";
// Figuras de mayor a menor, para rellenar con silencios lo que sobra.
const TYPES_BY_LENGTH = Object.keys(NOTE_TYPES).sort((a, b) => NOTE_TYPES[b] - NOTE_TYPES[a]);

const divisionsAt = (measure) => Number(attributeAt(measure, "divisions")) || 1;

/** Duración que pide la indicación de compás, en divisiones (null si no hay indicación). */
export function measureCapacity(measure) {
  const time = timeAt(measure);
  return time ? (time.beats * divisionsAt(measure) * 4) / time.beatType : null;
}

/**
 * Voz a la que pertenece un <forward> sin <voice>: la de la nota que lo sigue
 * (si no hay un <backup> por medio) o, si no, la de la nota anterior.
 */
function forwardVoice(forward, lastVoice, firstVoice) {
  const own = child(forward, "voice")?.textContent;
  if (own) return own;
  for (let el = forward.nextElementSibling; el; el = el.nextElementSibling) {
    if (el.tagName === "backup") break;
    if (el.tagName === "note") return voiceOf(el);
  }
  return lastVoice ?? firstVoice;
}

/**
 * Elementos que ocupan tiempo en un compás, en orden: `{ el, voice, onset,
 * duration, padding }` (en divisiones). `el` es la nota principal de cada acorde,
 * un silencio o un <forward>; `padding` marca el relleno invisible del OMR.
 */
export function measureEvents(measure) {
  const events = [];
  const notes = [...measure.querySelectorAll(":scope > note")];
  const firstVoice = notes.length ? voiceOf(notes[0]) : "1";
  let position = 0;
  let lastVoice = null;
  for (const el of measure.children) {
    const duration = Number(child(el, "duration")?.textContent || 0);
    if (el.tagName === "note") {
      if (child(el, "grace") || child(el, "chord")) continue;
      lastVoice = voiceOf(el);
      events.push({ el, voice: lastVoice, onset: position, duration, padding: isHiddenRest(el) });
      position += duration;
    } else if (el.tagName === "backup") {
      position -= duration;
      lastVoice = null;
    } else if (el.tagName === "forward") {
      const voice = forwardVoice(el, lastVoice, firstVoice);
      events.push({ el, voice, onset: position, duration, padding: true });
      position += duration;
    }
  }
  return events;
}

const voiceEvents = (measure, voice) => measureEvents(measure).filter((e) => e.voice === voice);

/** Último elemento del documento que pertenece al evento (la última nota del acorde). */
const lastElementOf = (event) =>
  event.el.tagName === "note" ? chordGroup(event.el).at(-1) : event.el;

/** Cursor en la nota (o silencio, o <forward>) `el`. */
export function cursorAt(el) {
  const head = el.tagName === "note" ? chordGroup(el)[0] : el;
  const measure = head.closest("measure");
  const part = measure.parentNode;
  const event = measureEvents(measure).find((e) => e.el === head);
  return {
    part: [...part.ownerDocument.querySelectorAll("part")].indexOf(part),
    measure: measuresOf(part).indexOf(measure),
    voice: event?.voice ?? voiceOf(head),
    onset: (event?.onset ?? 0) / divisionsAt(measure),
  };
}

/** Cursor al principio del compás `index` de la parte `part`, en la primera voz. */
export function cursorAtMeasure(xmlDoc, part, index) {
  const measure = measuresOf(xmlDoc.querySelectorAll("part")[part])[index];
  if (!measure) return null;
  const first = measureEvents(measure)[0];
  return { part, measure: index, voice: first?.voice ?? "1", onset: 0 };
}

/**
 * Lo que hay en el cursor: `{ measure, divisions, events (de su voz), index,
 * units, event }`. `index` es el primer evento que empieza en el cursor o
 * después; si no hay ninguno, `event` es null (el cursor está al final de la voz).
 * Devuelve null si el compás ya no existe.
 */
export function resolveCursor(xmlDoc, cursor) {
  const part = xmlDoc.querySelectorAll("part")[cursor?.part];
  const measure = part ? measuresOf(part)[cursor.measure] : null;
  if (!measure) return null;
  const divisions = divisionsAt(measure);
  const units = Math.round(cursor.onset * divisions);
  const events = voiceEvents(measure, cursor.voice);
  let index = events.findIndex((e) => e.onset >= units);
  if (index < 0) index = events.length;
  return { measure, divisions, events, index, units, event: events[index] ?? null };
}

/** Puntos del compás donde se puede poner el cursor: el inicio de cada evento y, si falta tiempo, el final. */
function cursorSlots(measure, voice) {
  const events = voiceEvents(measure, voice);
  const end = events.length ? events.at(-1).onset + events.at(-1).duration : 0;
  const capacity = measureCapacity(measure);
  const slots = events.map((e) => e.onset);
  if (capacity == null || end < capacity || !events.length) slots.push(end);
  return slots;
}

/**
 * Cursor en el elemento siguiente (`1`) o anterior (`-1`) de la voz; al pasar del
 * último (o del primero) va al compás de al lado. Devuelve null si no hay más.
 */
export function stepCursor(xmlDoc, cursor, direction) {
  const resolved = resolveCursor(xmlDoc, cursor);
  if (!resolved) return null;
  const { measure, divisions, units } = resolved;
  const slots = cursorSlots(measure, cursor.voice);
  let index = slots.findIndex((onset) => onset >= units);
  if (index < 0) index = slots.length - 1;
  const target = index + direction;
  if (target >= 0 && target < slots.length) {
    return { ...cursor, onset: slots[target] / divisions };
  }
  const part = measure.parentNode;
  const neighbour = measuresOf(part)[cursor.measure + direction];
  if (!neighbour) return null;
  const neighbourSlots = cursorSlots(neighbour, cursor.voice);
  const onset = direction > 0 ? neighbourSlots[0] : neighbourSlots.at(-1);
  return {
    ...cursor,
    measure: cursor.measure + direction,
    onset: onset / divisionsAt(neighbour),
  };
}

/** Cursor al principio del compás siguiente (`1`) o anterior (`-1`), o null. */
export function measureCursor(xmlDoc, cursor, direction) {
  const part = xmlDoc.querySelectorAll("part")[cursor.part];
  if (!part || !measuresOf(part)[cursor.measure + direction]) return null;
  return { ...cursor, measure: cursor.measure + direction, onset: 0 };
}

/** Miembro de un grupo irregular que empieza justo en el cursor, o null. */
function tupletSlot(resolved) {
  const event = resolved.event;
  return event &&
    event.onset === resolved.units &&
    event.el.tagName === "note" &&
    child(event.el, "time-modification")
    ? event
    : null;
}

/**
 * Eventos del grupo irregular que empieza en `events[index]`: los seguidos con
 * proporción hasta la marca de final (o, sin marcas, hasta juntar `actual`).
 */
function tupletGroupFrom(events, index) {
  const group = [];
  const first = events[index]?.el;
  const actual = Number(first?.querySelector("time-modification > actual-notes")?.textContent) || 1;
  const marked = !!first?.querySelector(":scope > notations > tuplet");
  for (let i = index; i < events.length; i++) {
    const el = events[i].el;
    if (el.tagName !== "note" || !child(el, "time-modification")) break;
    if (i > index && el.querySelector(':scope > notations > tuplet[type="start"]')) break;
    group.push(events[i]);
    if (el.querySelector(':scope > notations > tuplet[type="stop"]')) break;
    if (!marked && group.length >= actual) break;
  }
  return group;
}

/** Si los grupos irregulares que pisan los eventos `consumed` quedan pisados enteros. */
function wholeTuplets(consumed, events) {
  for (let i = 0; i < consumed.length; i++) {
    const el = consumed[i].el;
    if (el.tagName !== "note" || !child(el, "time-modification")) continue;
    const index = events.indexOf(consumed[i]);
    if (!isTupletStart(consumed[i], events)) return false;
    const group = tupletGroupFrom(events, index);
    if (!consumed.includes(group.at(-1))) return false;
    i += group.length - 1;
  }
  return true;
}

/** Si el miembro `slot` es el primero de su grupo (insertar delante no rompe el grupo). */
function isTupletStart(slot, events) {
  if (slot.el.querySelector(':scope > notations > tuplet[type="start"]')) return true;
  const previous = events[events.indexOf(slot) - 1];
  return !previous || previous.el.tagName !== "note" || !child(previous.el, "time-modification");
}

/** Eventos que se pisan al escribir `units` divisiones desde el cursor, y cuánto ocupan. */
function overwritten(resolved, units) {
  const consumed = [];
  let total = 0;
  for (let i = resolved.index; i < resolved.events.length && total < units; i++) {
    consumed.push(resolved.events[i]);
    total += resolved.events[i].duration;
  }
  return { consumed, total };
}

/**
 * Comprueba si se puede escribir una figura en el cursor sin modificar nada.
 * Devuelve `{ reason }` con el motivo si no se puede, o `{ rescale }` (si hay que
 * multiplicar las divisiones de la parte, con lo que el comando debe guardar la
 * parte entera y no solo el compás).
 */
export function planWrite(xmlDoc, cursor, { type, dots = 0, insert = false }) {
  const resolved = resolveCursor(xmlDoc, cursor);
  if (!resolved) return { reason: "El cursor ya no está en la partitura." };
  if (!(type in NOTE_TYPES)) return { reason: "Figura no admitida." };
  const quarters = dottedQuarters(type, dots);
  const factor = divisionsFactor(resolved.measure, quarters);
  const slot = tupletSlot(resolved);
  if (insert) {
    if (slot && !isTupletStart(slot, resolved.events)) {
      return { reason: "No se puede insertar en medio de un grupo irregular." };
    }
    return { rescale: factor > 1 };
  }
  const units = quarters * resolved.divisions;
  // En un grupo irregular se escribe nota a nota, con la figura del grupo, salvo
  // que la figura elegida ocupe el grupo entero desde su principio: entonces lo
  // sustituye (como en MuseScore).
  if (slot) {
    const group = tupletGroupFrom(resolved.events, resolved.index);
    const whole =
      isTupletStart(slot, resolved.events) &&
      units >= group.reduce((sum, e) => sum + e.duration, 0);
    if (!whole) return { rescale: false, tuplet: true };
  }

  const { consumed, total } = overwritten(resolved, units);
  if (!wholeTuplets(consumed, resolved.events)) {
    return {
      reason:
        "La nota acabaría en medio de un grupo irregular: escribe dentro de él nota a nota o elige una figura que lo ocupe entero.",
    };
  }
  const capacity = measureCapacity(resolved.measure);
  if (total < units && capacity != null) {
    const start = consumed.length ? consumed[0].onset : resolved.units;
    const free = capacity - start;
    if (start + units > capacity) {
      const time = timeAt(resolved.measure);
      const beatUnits = (resolved.divisions * 4) / time.beatType;
      return {
        reason:
          free > 0
            ? `No cabe en el compás: solo quedan ${formatNumber(free / beatUnits)} partes.`
            : "El compás ya está completo: pasa al siguiente o usa el modo inserción (Ctrl+I).",
      };
    }
  }
  return { rescale: factor > 1 };
}

/** Altura que tendrá una nota escrita: `pitch` puede traer la octava o calcularse. */
function resolvePitch(measure, anchor, pitch, reference) {
  const fifths = fifthsAt(measure);
  if (pitch.octave != null) {
    return {
      step: pitch.step,
      alter: pitch.alter ?? keyAlter(pitch.step, fifths),
      octave: pitch.octave,
    };
  }
  const keyed = pitch.alter ?? keyAlter(pitch.step, fifths);
  const octave = nearestOctave(pitch.step, keyed, reference);
  if (pitch.alter != null) return { step: pitch.step, alter: pitch.alter, octave };
  // Sin alteración pedida: la de la armadura o la que lleve antes esa nota en el compás.
  let alter = keyed;
  for (const note of measure.querySelectorAll(":scope > note")) {
    if (anchor && (note === anchor || note.compareDocumentPosition(anchor) & 2)) break;
    const p = child(note, "pitch");
    if (
      p &&
      child(p, "step").textContent === pitch.step &&
      Number(child(p, "octave").textContent) === octave
    ) {
      alter = Number(child(p, "alter")?.textContent || 0);
    }
  }
  return { step: pitch.step, alter, octave };
}

/**
 * Altura MIDI de la última nota de la voz `voice` antes de `stop` en la parte (o
 * hasta `stop` incluido, con `inclusive`). Si `stop` es un compás, se mira hasta
 * antes de él. Null si no hay ninguna.
 */
function referenceBefore(part, voice, stop, inclusive = false) {
  let reference = null;
  for (const note of part.querySelectorAll("note")) {
    const isStop = note === stop;
    // `stop` va antes que la nota (o la contiene, si es el compás): se ha llegado.
    if (!isStop && note.compareDocumentPosition(stop) & 2) break;
    if (isStop && !inclusive) break;
    if (voiceOf(note) === voice) reference = midiOf(note) ?? reference;
    if (isStop) break;
  }
  return reference;
}

/** Crea una <note> (o un silencio si `pitch` es null) con la figura y la voz dadas. */
function createNote(ref, { pitch, units, type, dots, voice, staff }) {
  const note = element(ref, "note");
  note.setAttribute("id", nextNoteId(ref.ownerDocument));
  if (pitch) {
    const pitchEl = element(ref, "pitch");
    writePitch(pitchEl, pitch.step, pitch.alter, pitch.octave);
    note.appendChild(pitchEl);
  } else {
    note.appendChild(element(ref, "rest"));
  }
  note.appendChild(element(ref, "duration", units));
  note.appendChild(element(ref, "voice", voice));
  if (type) note.appendChild(element(ref, "type", type));
  for (let i = 0; i < dots; i++) note.appendChild(element(ref, "dot"));
  if (staff) note.appendChild(element(ref, "staff", staff));
  return note;
}

/**
 * Silencios que suman `units` divisiones, de menor a mayor figura: van detrás de
 * una nota, así que los cortos primero dejan los largos cuadrados con el pulso.
 */
function restsFor(ref, units, divisions, voice, staff) {
  const rests = [];
  let left = units;
  for (const type of TYPES_BY_LENGTH) {
    const size = NOTE_TYPES[type] * divisions;
    if (!Number.isInteger(size)) continue;
    while (left >= size) {
      rests.push(createNote(ref, { pitch: null, units: size, type, dots: 0, voice, staff }));
      left -= size;
    }
  }
  // Lo que no se puede escribir con figuras normales (p. ej. tras un tresillo) queda como relleno.
  if (left > 0) {
    const rest = createNote(ref, { pitch: null, units: left, type: null, dots: 0, voice, staff });
    rest.setAttribute("print-object", "no");
    rests.unshift(rest);
  }
  return rests.reverse();
}

/** Convierte una nota existente (de la misma duración) en la nota o silencio que se escribe. */
function reuseNote(note, { pitch, type, dots }) {
  chordGroup(note)
    .slice(1)
    .forEach((n) => n.remove());
  note.removeAttribute("print-object");
  for (const tag of ["tie", "accidental"]) {
    note.querySelectorAll(`:scope > ${tag}`).forEach((el) => el.remove());
  }
  // De las notaciones solo se conserva el corchete del grupo irregular.
  const notations = child(note, "notations");
  if (notations) {
    [...notations.children].filter((el) => el.tagName !== "tuplet").forEach((el) => el.remove());
    if (notations.children.length === 0) notations.remove();
  }
  if (pitch) {
    child(note, "rest")?.remove();
    let pitchEl = child(note, "pitch");
    if (!pitchEl) {
      pitchEl = element(note, "pitch");
      insertInOrder(note, pitchEl);
    }
    writePitch(pitchEl, pitch.step, pitch.alter, pitch.octave);
  } else {
    for (const tag of ["pitch", "stem", "beam", "notehead"]) {
      note.querySelectorAll(`:scope > ${tag}`).forEach((el) => el.remove());
    }
    const rest = child(note, "rest") || element(note, "rest");
    rest.removeAttribute("measure");
    insertInOrder(note, rest);
  }
  let typeEl = child(note, "type");
  if (!typeEl) {
    typeEl = element(note, "type");
    insertInOrder(note, typeEl);
  }
  typeEl.textContent = type;
  note.querySelectorAll(":scope > dot").forEach((d) => d.remove());
  for (let i = 0; i < dots; i++) insertInOrder(note, element(note, "dot"));
  return note;
}

/**
 * Escribe una nota (`pitch = { step, alter?, octave? }`) o un silencio (`pitch`
 * null) en el cursor. Sin octava, se elige la más cercana a `reference` (altura
 * MIDI de la nota anterior); sin alteración, la de la armadura o la que ya lleve
 * esa nota antes en el compás.
 *
 * Devuelve `{ noteId, cursor }` (la nota escrita y dónde queda el cursor) o
 * false si no se puede (ver `planWrite`).
 */
export function writeAtCursor(
  xmlDoc,
  cursor,
  { pitch = null, type, dots = 0, insert = false, reference = null }
) {
  const plan = planWrite(xmlDoc, cursor, { type, dots, insert });
  if (plan.reason) return false;
  let resolved = resolveCursor(xmlDoc, cursor);
  if (plan.tuplet) return writeInTuplet(resolved, cursor, { pitch, reference });
  const quarters = dottedQuarters(type, dots);
  const factor = divisionsFactor(resolved.measure, quarters);
  if (factor > 1) {
    rescaleDivisions(resolved.measure.parentNode, factor);
    resolved = resolveCursor(xmlDoc, cursor);
  }
  const { measure, divisions, events } = resolved;
  const part = measure.parentNode;
  const units = quarters * divisions;
  const { consumed, total } = insert ? { consumed: [], total: 0 } : overwritten(resolved, units);

  // Dónde va la nota: delante del primer evento pisado (o del que hay en el cursor).
  const anchor = consumed[0]?.el ?? (insert ? resolved.event?.el : null) ?? null;
  const template =
    consumed.find((e) => e.el.tagName === "note")?.el ??
    events.find((e) => e.el.tagName === "note")?.el ??
    null;
  const voice = cursor.voice;
  const staff = template ? child(template, "staff")?.textContent : null;
  // Octava: la más cercana a la nota anterior de la voz; si no hay, a la que se sobrescribe.
  const previous = anchor
    ? referenceBefore(part, voice, anchor)
    : events.length
      ? referenceBefore(part, voice, lastElementOf(events.at(-1)), true)
      : referenceBefore(part, voice, measure);
  const near = reference ?? previous ?? (anchor ? midiOf(anchor) : null) ?? 71; // Si4 por defecto
  const written = pitch ? resolvePitch(measure, anchor, pitch, near) : null;
  const spec = { pitch: written, units, type, dots, voice, staff };

  let note;
  let last; // último elemento escrito (para ajustar el <backup> de detrás)
  const only = consumed[0];
  if (consumed.length === 1 && total === units && only.el.tagName === "note") {
    // Misma duración que lo que había: se reutiliza la nota (conserva barras de unión…).
    note = reuseNote(only.el, spec);
    last = note;
  } else {
    note = createNote(measure, spec);
    if (anchor) {
      anchor.before(note);
    } else if (events.length) {
      lastElementOf(events.at(-1)).after(note);
    } else {
      // La voz no tiene nada en este compás: se escribe al final, volviendo al principio si hace falta.
      const length = measureEvents(measure).reduce(
        (end, e) => Math.max(end, e.onset + e.duration),
        0
      );
      const barline = measure.querySelector(':scope > barline[location="right"]');
      if (length > 0) {
        const backup = element(measure, "backup");
        backup.appendChild(element(measure, "duration", length));
        measure.insertBefore(backup, barline);
      }
      measure.insertBefore(note, barline);
    }
    last = note;
    consumed.forEach((event, i) => {
      const isLast = i === consumed.length - 1;
      const left = total - units;
      if (isLast && left > 0) {
        if (event.padding) {
          // Lo que sobra del relleno sigue siendo relleno.
          child(event.el, "duration").textContent = String(left);
          event.el.querySelectorAll(":scope > type, :scope > dot").forEach((el) => el.remove());
          last = event.el;
          return;
        }
        const rests = restsFor(measure, left, divisions, voice, staff);
        last.after(...rests);
        last = rests.at(-1);
      }
      if (event.el.tagName === "note") chordGroup(event.el).forEach((n) => n.remove());
      else event.el.remove();
    });
  }
  // Si la voz se ha alargado, las demás voces del compás tienen que seguir empezando en su sitio.
  const grown = insert ? units : Math.max(0, units - total);
  if (grown) adjustFollowingBackup(last, grown);
  // Si la voz se pasa del compás, sobra el relleno invisible que hubiera.
  if (grown) trimPadding(measure);

  repairBeams(measure);
  autoBeam(measure);
  refreshAccidentals(measure);

  const onset = (consumed[0]?.onset ?? resolved.units) + units;
  return { noteId: note.getAttribute("id"), cursor: advanceCursor(cursor, measure, onset) };
}

/** Cursor en `onset` (divisiones) del compás; al llenar el compás pasa al siguiente. */
function advanceCursor(cursor, measure, onset) {
  const capacity = measureCapacity(measure);
  const remaining = voiceEvents(measure, cursor.voice).some((e) => e.onset >= onset);
  const next = measuresOf(measure.parentNode)[cursor.measure + 1];
  return !remaining && capacity != null && onset >= capacity && next
    ? { ...cursor, measure: cursor.measure + 1, onset: 0 }
    : { ...cursor, onset: onset / divisionsAt(measure) };
}

/**
 * Escribe en el miembro del grupo irregular que hay en el cursor: cambia la
 * altura (o lo vuelve silencio) y conserva su figura, su proporción y el
 * corchete. El cursor pasa al miembro siguiente.
 */
function writeInTuplet(resolved, cursor, { pitch, reference }) {
  const { measure, event } = resolved;
  const member = event.el;
  const part = measure.parentNode;
  const near = reference ?? referenceBefore(part, cursor.voice, member) ?? midiOf(member) ?? 71;
  const written = pitch ? resolvePitch(measure, member, pitch, near) : null;
  const type = child(member, "type")?.textContent || null;
  const dots = member.querySelectorAll(":scope > dot").length;
  const note = reuseNote(member, { pitch: written, type, dots });
  if (!type) child(note, "type")?.remove();
  repairBeams(measure);
  autoBeam(measure);
  refreshAccidentals(measure);
  return {
    noteId: note.getAttribute("id"),
    cursor: advanceCursor(cursor, measure, event.onset + event.duration),
  };
}

/** Añade al acorde de `group` la nota `step`/`octave`/`alter` y devuelve su id. */
function insertChordNote(group, step, alter, octave) {
  const head = group[0];
  const note = head.cloneNode(true);
  for (const tag of ["beam", "tie", "notations", "lyric", "accidental", "notehead"]) {
    note.querySelectorAll(`:scope > ${tag}`).forEach((el) => el.remove());
  }
  writePitch(child(note, "pitch"), step, alter, octave);
  insertInOrder(note, element(note, "chord"));
  note.setAttribute("id", nextNoteId(head.ownerDocument));
  group.at(-1).after(note);
  refreshAccidentals(head.closest("measure"));
  return note.getAttribute("id");
}

/** Nota más aguda del acorde de `noteEl` (null si es un silencio). */
const topOf = (noteEl) =>
  chordGroup(noteEl)
    .filter((n) => child(n, "pitch"))
    .sort((a, b) => midiOf(b) - midiOf(a))[0] || null;

/**
 * Añade la nota `step` al acorde de `noteEl`, por encima de su nota más aguda
 * (Mayús+A–G en MuseScore). `alter` null: la de la armadura. Devuelve el id de la
 * nota nueva o false si `noteEl` es un silencio.
 */
export function addChordNote(noteEl, step, alter = null) {
  const top = topOf(noteEl);
  if (!top || !STEPS.includes(step)) return false;
  const value = alter ?? keyAlter(step, fifthsAt(noteEl.closest("measure")));
  let octave = Number(top.querySelector("pitch > octave").textContent) - 1;
  while (midiOfPitch(step, value, octave) <= midiOf(top)) octave++;
  return insertChordNote(chordGroup(noteEl), step, value, octave);
}

/**
 * Añade al acorde una nota a un intervalo (2 = segunda… 9 = novena) por encima de
 * su nota más aguda, dentro de la armadura (Alt+2–9 en MuseScore).
 */
export function addInterval(noteEl, interval) {
  const top = topOf(noteEl);
  if (!top || interval < 2) return false;
  const index = STEPS.indexOf(top.querySelector("pitch > step").textContent) + interval - 1;
  const step = STEPS[index % 7];
  const octave = Number(top.querySelector("pitch > octave").textContent) + Math.floor(index / 7);
  return insertChordNote(
    chordGroup(noteEl),
    step,
    keyAlter(step, fifthsAt(noteEl.closest("measure"))),
    octave
  );
}

/**
 * Nota de adorno delante de la nota (o acorde): acciaccatura (corchea tachada,
 * `slash`) o appoggiatura. Empieza con la misma altura, para subirla o bajarla con
 * ↑↓ como en MuseScore. No ocupa tiempo. Devuelve su id o false (silencio).
 */
export function addGraceNote(noteEl, { slash = true, type = "eighth" } = {}) {
  const head = chordGroup(noteEl)[0];
  const pitch = child(head, "pitch");
  if (!pitch || !(type in NOTE_TYPES)) return false;
  const grace = element(head, "note");
  grace.setAttribute("id", nextNoteId(head.ownerDocument));
  const mark = element(head, "grace");
  if (slash) mark.setAttribute("slash", "yes");
  grace.append(mark, pitch.cloneNode(true));
  for (const tag of ["voice", "staff"]) {
    const value = child(head, tag)?.textContent;
    if (value) insertInOrder(grace, element(head, tag, value));
  }
  insertInOrder(grace, element(head, "type", type));
  // Delante de las indicaciones de la nota, para que sigan siendo suyas.
  let anchor = head;
  while (anchor.previousElementSibling?.tagName === "direction") {
    anchor = anchor.previousElementSibling;
  }
  anchor.before(grace);
  refreshAccidentals(head.closest("measure"));
  return grace.getAttribute("id");
}

// ---------------------------------------------------------------- relleno invisible

/**
 * Convierte los <forward> (huecos que deja el OMR) en silencios invisibles de su
 * voz, con id: así el editor los dibuja en gris y se pueden seleccionar, borrar
 * o sobrescribir como cualquier silencio. En MusicXML significan lo mismo.
 * Devuelve cuántos ha convertido.
 */
export function normalizePadding(xmlDoc) {
  let count = 0;
  for (const measure of xmlDoc.querySelectorAll("measure")) {
    const notes = [...measure.querySelectorAll(":scope > note")];
    const firstVoice = notes.length ? voiceOf(notes[0]) : "1";
    let lastVoice = null;
    for (const el of [...measure.children]) {
      if (el.tagName === "note") {
        if (!child(el, "chord") && !child(el, "grace")) lastVoice = voiceOf(el);
        continue;
      }
      if (el.tagName === "backup") lastVoice = null;
      if (el.tagName !== "forward") continue;
      const duration = Number(child(el, "duration")?.textContent || 0);
      if (!duration) continue;
      const voice = forwardVoice(el, lastVoice, firstVoice);
      const staff =
        child(el, "staff")?.textContent ||
        notes.find((n) => voiceOf(n) === voice && child(n, "staff"))?.querySelector("staff")
          .textContent ||
        null;
      const rest = createNote(measure, {
        pitch: null,
        units: duration,
        type: null,
        dots: 0,
        voice,
        staff,
      });
      rest.setAttribute("print-object", "no");
      el.replaceWith(rest);
      lastVoice = voice;
      count++;
    }
  }
  return count;
}

/**
 * Quita relleno invisible del compás con su tiempo: todo (`all`) o, en
 * cada voz, solo lo que hace que la voz dure más que el compás. Ajusta los
 * <backup> para que las demás voces sigan en su sitio. Devuelve si cambió algo.
 */
export function trimPadding(measure, { all = false } = {}) {
  const capacity = measureCapacity(measure);
  const byVoice = {};
  for (const event of measureEvents(measure)) (byVoice[event.voice] ||= []).push(event);
  let changed = false;
  for (const events of Object.values(byVoice)) {
    const end = events.length ? events.at(-1).onset + events.at(-1).duration : 0;
    let excess = all ? Infinity : capacity == null ? 0 : end - capacity;
    // Del final hacia el principio: el relleno del final es el que sobra.
    for (const event of [...events].reverse()) {
      if (excess <= 0) break;
      if (!event.padding) continue;
      const cut = Math.min(event.duration, excess);
      adjustFollowingBackup(event.el, -cut);
      if (cut === event.duration) {
        event.el.remove();
      } else {
        child(event.el, "duration").textContent = String(event.duration - cut);
        event.el.querySelectorAll(":scope > type, :scope > dot").forEach((el) => el.remove());
      }
      excess -= cut;
      changed = true;
    }
  }
  return changed;
}
