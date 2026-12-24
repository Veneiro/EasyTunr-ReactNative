/**
 * Todo lo que no son notas: dinámicas, reguladores, articulaciones, calderón,
 * ligaduras de expresión, barras de compás, repeticiones, casillas, saltos
 * (D.C., D.S., Coda…), cambios de clave, armadura y compás, e insertar o borrar
 * compases. Son los errores del OMR que no se arreglaban cambiando notas.
 *
 * Como scoreModel.js, solo modifica el DOM del MusicXML (sin dibujo), así que se
 * prueba con Jest. Cada función devuelve false si no hubo cambio, para que el
 * comando no se apunte en el historial. Las marcas que se pueden quitar se
 * listan con una clave (`noteMarks`, `measureMarks`) y se quitan por esa clave,
 * porque deshacer y rehacer sustituyen los nodos y una referencia no serviría.
 */
import {
  attributeAt,
  measureSignatures,
  child,
  chordGroup,
  element,
  fifthsAt,
  insertInOrder,
  keyAlter,
  measuresOf,
  nextInVoice,
  nextNoteId,
  refreshAccidentals,
  writePitch,
} from "./scoreModel";
import { mergeTuplet, tupletMembers, tupletName, tupletRatio, ungroupTuplet } from "./scoreTuplets";

// ---------------------------------------------------------------- catálogo

/** Dinámicas de la paleta (nombre del elemento MusicXML = texto que se dibuja). */
export const DYNAMICS = ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "sf", "sfz", "fp"];

/** Articulaciones de la paleta: elemento MusicXML y nombre. */
export const ARTICULATIONS = [
  ["staccato", "Staccato"],
  ["staccatissimo", "Staccatissimo"],
  ["tenuto", "Tenuto"],
  ["accent", "Acento"],
  ["strong-accent", "Marcato"],
  ["breath-mark", "Respiración"],
  ["caesura", "Cesura"],
];

/** Ornamentos de la paleta (elementos de <ornaments>). */
export const ORNAMENTS = [
  ["trill-mark", "Trino"],
  ["mordent", "Mordente"],
  ["inverted-mordent", "Mordente inverso"],
  ["turn", "Grupeto"],
  ["inverted-turn", "Grupeto inverso"],
  ["tremolo", "Trémolo"],
];

/**
 * Textos habituales de la paleta. `below`: los de expresión van debajo y en
 * cursiva, como en MuseScore; los de tempo y técnica, encima.
 */
export const TEXTS = [
  { text: "rit.", below: false },
  { text: "rall.", below: false },
  { text: "accel.", below: false },
  { text: "a tempo", below: false },
  { text: "cresc.", below: true },
  { text: "dim.", below: true },
  { text: "dolce", below: true },
  { text: "espress.", below: true },
  { text: "legato", below: true },
  { text: "pizz.", below: false },
  { text: "arco", below: false },
];

/** Figuras de la unidad del metrónomo (`beat-unit`) y cuántas negras valen. */
export const TEMPO_UNITS = {
  half: { label: "Blanca", quarters: 2 },
  quarter: { label: "Negra", quarters: 1 },
  "quarter.": { label: "Negra con puntillo", quarters: 1.5 },
  eighth: { label: "Corchea", quarters: 0.5 },
};

/** Tipos de barra (a la derecha del compás) y su `bar-style`. */
export const BARLINES = {
  regular: { label: "Normal", style: null },
  double: { label: "Doble", style: "light-light" },
  final: { label: "Final", style: "light-heavy" },
  dashed: { label: "Discontinua", style: "dashed" },
};

/**
 * Saltos y marcas de repetición. `at`: al principio o al final del compás.
 * `words`: texto (si no, `symbol` es el elemento: segno o coda). `sound`: lo que
 * oye un reproductor (atributos de <sound>).
 */
export const JUMPS = {
  segno: { label: "Segno", at: "start", symbol: "segno", sound: { segno: "segno" } },
  coda: { label: "Coda", at: "start", symbol: "coda", sound: { coda: "coda" } },
  toCoda: { label: "To Coda", at: "end", words: "To Coda", sound: { tocoda: "coda" } },
  fine: { label: "Fine", at: "end", words: "Fine", sound: { fine: "yes" } },
  dc: { label: "D.C.", at: "end", words: "D.C.", sound: { dacapo: "yes" } },
  dcFine: { label: "D.C. al Fine", at: "end", words: "D.C. al Fine", sound: { dacapo: "yes" } },
  ds: { label: "D.S.", at: "end", words: "D.S.", sound: { dalsegno: "segno" } },
  dsCoda: {
    label: "D.S. al Coda",
    at: "end",
    words: "D.S. al Coda",
    sound: { dalsegno: "segno" },
  },
};

/** Claves de la paleta: signo y línea de MusicXML. */
export const CLEFS = {
  treble: { label: "Sol", sign: "G", line: 2 },
  bass: { label: "Fa", sign: "F", line: 4 },
  alto: { label: "Do en 3ª", sign: "C", line: 3 },
  tenor: { label: "Do en 4ª", sign: "C", line: 4 },
};

/** Armaduras de 7 bemoles a 7 sostenidos, con el nombre de la tonalidad mayor. */
export const KEYS = [
  [-7, "Do♭"],
  [-6, "Sol♭"],
  [-5, "Re♭"],
  [-4, "La♭"],
  [-3, "Mi♭"],
  [-2, "Si♭"],
  [-1, "Fa"],
  [0, "Do"],
  [1, "Sol"],
  [2, "Re"],
  [3, "La"],
  [4, "Mi"],
  [5, "Si"],
  [6, "Fa♯"],
  [7, "Do♯"],
];

const DYNAMIC_NAMES = new Set([...DYNAMICS, "sfp", "sfpp", "rf", "rfz", "sffz", "fz", "pf", "n"]);
const ARTICULATION_NAMES = Object.fromEntries(ARTICULATIONS);
const ORNAMENT_NAMES = Object.fromEntries(ORNAMENTS);
const ACCIDENTAL_VALUES = {
  sharp: 1,
  flat: -1,
  natural: 0,
  "double-sharp": 2,
  "sharp-sharp": 2,
  "flat-flat": -2,
};
const STEPS = "CDEFGAB";
// Orden de los hijos de <attributes>, <barline> y <direction> según el esquema.
const ATTRIBUTES_ORDER = [
  "footnote",
  "level",
  "divisions",
  "key",
  "time",
  "staves",
  "part-symbol",
  "instruments",
  "clef",
  "staff-details",
  "transpose",
  "directive",
  "measure-style",
];
const BARLINE_ORDER = [
  "bar-style",
  "footnote",
  "level",
  "wavy-line",
  "segno",
  "coda",
  "fermata",
  "ending",
  "repeat",
];
const NOTATIONS_ORDER = [
  "tied",
  "slur",
  "tuplet",
  "ornaments",
  "articulations",
  "fermata",
  "arpeggiate",
];

// ---------------------------------------------------------------- utilidades

/** Inserta `el` en `parent` en la posición que le toca según `order`. */
function insertOrdered(parent, el, order) {
  const index = order.indexOf(el.tagName);
  const before = [...parent.children].find((c) => order.indexOf(c.tagName) > index);
  parent.insertBefore(el, before || null);
}

/** Hijo `tag` de `parent`, creado en su sitio (según `order`) si no existe. */
function ensureChild(parent, tag, order) {
  let el = child(parent, tag);
  if (!el) {
    el = element(parent, tag);
    insertOrdered(parent, el, order);
  }
  return el;
}

/** Quita `el` y, si se queda vacío, también su padre (y así hacia arriba hasta `stop`). */
function removeAndPrune(el, stop) {
  let parent = el.parentNode;
  el.remove();
  while (parent && parent !== stop && parent.children.length === 0) {
    const next = parent.parentNode;
    parent.remove();
    parent = next;
  }
}

/** Pentagrama de una nota (1 si no lo indica). */
const staffOf = (el) => child(el, "staff")?.textContent || "1";

/** Número de pentagramas de la parte en `measure`. */
const stavesAt = (measure) => Number(attributeAt(measure, "staves")) || 1;

/** Primer elemento del compás que ocupa tiempo o lo mueve (nota, backup, forward). */
const firstTimedChild = (measure) =>
  [...measure.children].find((el) => ["note", "backup", "forward"].includes(el.tagName)) || null;

/** Compases en la misma posición en todas las partes. */
function measureColumn(measure) {
  const index = measuresOf(measure.parentNode).indexOf(measure);
  return [...measure.ownerDocument.querySelectorAll("part")]
    .map((part) => measuresOf(part)[index])
    .filter(Boolean);
}

// ---------------------------------------------------------------- notas: notaciones

/** Principal del acorde de `noteEl` (las marcas van en ella). */
const headOf = (noteEl) => chordGroup(noteEl)[0];

/** <notations> de la nota, creado si hace falta. */
const notationsOf = (noteEl) => {
  let notations = child(noteEl, "notations");
  if (!notations) {
    notations = element(noteEl, "notations");
    insertInOrder(noteEl, notations);
  }
  return notations;
};

/** Pone o quita la articulación `name` (staccato, accent…) en la nota o acorde. */
export function toggleArticulation(noteEl, name) {
  if (!ARTICULATION_NAMES[name]) return false;
  const head = headOf(noteEl);
  const existing = head.querySelector(`:scope > notations > articulations > ${name}`);
  if (existing) {
    removeAndPrune(existing, head);
    return true;
  }
  const notations = notationsOf(head);
  const articulations = ensureChild(notations, "articulations", NOTATIONS_ORDER);
  articulations.appendChild(element(head, name));
  return true;
}

/** Pone o quita el calderón en la nota o acorde. */
export function toggleFermata(noteEl) {
  const head = headOf(noteEl);
  const existing = head.querySelector(":scope > notations > fermata");
  if (existing) {
    removeAndPrune(existing, head);
    return true;
  }
  const fermata = element(head, "fermata");
  fermata.setAttribute("type", "upright");
  insertOrdered(notationsOf(head), fermata, NOTATIONS_ORDER);
  return true;
}

/** Pone o quita el ornamento `name` (trino, mordente, grupeto, trémolo) en la nota o acorde. */
export function toggleOrnament(noteEl, name) {
  if (!ORNAMENT_NAMES[name]) return false;
  const head = headOf(noteEl);
  const existing = head.querySelector(`:scope > notations > ornaments > ${name}`);
  if (existing) {
    removeAndPrune(existing, head);
    return true;
  }
  const ornaments = ensureChild(notationsOf(head), "ornaments", NOTATIONS_ORDER);
  // El trémolo de una nota lleva el número de rayas (3: semicorcheas rápidas).
  const el = element(head, name, name === "tremolo" ? "3" : undefined);
  if (name === "tremolo") el.setAttribute("type", "single");
  ornaments.appendChild(el);
  return true;
}

/** Pone o quita el arpegio en el acorde (va en todas sus notas, para que se dibuje entero). */
export function toggleArpeggio(noteEl) {
  const group = chordGroup(noteEl);
  const present = group.some((n) => n.querySelector(":scope > notations > arpeggiate"));
  if (present) {
    group.forEach((n) => {
      const el = n.querySelector(":scope > notations > arpeggiate");
      if (el) removeAndPrune(el, n);
    });
    return true;
  }
  if (group.length < 2) return false;
  group.forEach((n) => insertOrdered(notationsOf(n), element(n, "arpeggiate"), NOTATIONS_ORDER));
  return true;
}

/** Elementos <slur type="stop"> que cierran la ligadura `number` después de `head` en la parte. */
function slurStopAfter(head, number) {
  const notes = [...head.closest("part").querySelectorAll("note")];
  for (const note of notes.slice(notes.indexOf(head) + 1)) {
    const stop = [...note.querySelectorAll(':scope > notations > slur[type="stop"]')].find(
      (slur) => (slur.getAttribute("number") || "1") === number
    );
    if (stop) return stop;
  }
  return null;
}

/**
 * Ligadura de expresión (S en MuseScore): si la nota ya empieza una, la quita;
 * si no, la pone hasta la nota siguiente de la misma voz. Devuelve false si no
 * hay nota siguiente.
 */
export function toggleSlur(noteEl) {
  const head = headOf(noteEl);
  const start = head.querySelector(':scope > notations > slur[type="start"]');
  if (start) {
    const number = start.getAttribute("number") || "1";
    const stop = slurStopAfter(head, number);
    if (stop) removeAndPrune(stop, stop.closest("note"));
    removeAndPrune(start, head);
    return true;
  }
  const next = nextInVoice(head);
  if (!next) return false;
  // Número libre: si la nota ya cierra otra ligadura, se usa otro para no confundirlas.
  const used = new Set(
    [...head.querySelectorAll(":scope > notations > slur")].map(
      (slur) => slur.getAttribute("number") || "1"
    )
  );
  const number = ["1", "2", "3", "4", "5", "6"].find((n) => !used.has(n));
  const mark = (note, type) => {
    const slur = element(note, "slur");
    slur.setAttribute("type", type);
    slur.setAttribute("number", number);
    insertOrdered(notationsOf(note), slur, NOTATIONS_ORDER);
  };
  mark(head, "start");
  mark(next, "stop");
  return true;
}

// ---------------------------------------------------------------- indicaciones (<direction>)

/** Crea un <direction> con `content` (elementos de <direction-type>) y lo devuelve. */
function makeDirection(ref, placement, contents, { staff = null, sound = null } = {}) {
  const direction = element(ref, "direction");
  direction.setAttribute("placement", placement);
  for (const content of contents) {
    const type = element(ref, "direction-type");
    type.appendChild(content);
    direction.appendChild(type);
  }
  if (staff && staff !== "1") direction.appendChild(element(ref, "staff", staff));
  if (sound) {
    const soundEl = element(ref, "sound");
    for (const [name, value] of Object.entries(sound)) soundEl.setAttribute(name, value);
    direction.appendChild(soundEl);
  }
  return direction;
}

/** Indicaciones que van justo antes de la nota (en el mismo instante), de la más cercana hacia atrás. */
function directionsBefore(head) {
  const found = [];
  for (let el = head.previousElementSibling; el?.tagName === "direction";) {
    found.push(el);
    el = el.previousElementSibling;
  }
  return found;
}

/** Tipo de dinámica de un <direction> ("p", "mf"…) o null. */
function dynamicOf(direction) {
  const dynamics = direction.querySelector(":scope > direction-type > dynamics");
  const mark = dynamics && [...dynamics.children].find((el) => DYNAMIC_NAMES.has(el.tagName));
  return mark?.tagName || null;
}

/**
 * Dinámica `name` en la nota (debajo del pentagrama). Si la nota ya tiene una,
 * la cambia; si es la misma, la quita.
 */
export function setDynamic(noteEl, name) {
  if (!DYNAMICS.includes(name)) return false;
  const head = headOf(noteEl);
  const existing = directionsBefore(head).find((direction) => dynamicOf(direction));
  if (existing) {
    if (dynamicOf(existing) === name) {
      existing.remove();
      return true;
    }
    existing
      .querySelector(":scope > direction-type > dynamics")
      .replaceChildren(element(head, name));
    return true;
  }
  const dynamics = element(head, "dynamics");
  dynamics.appendChild(element(head, name));
  const direction = makeDirection(head, "below", [dynamics], {
    staff: child(head, "staff")?.textContent,
  });
  head.parentNode.insertBefore(direction, head);
  return true;
}

/** <wedge> de un <direction>, o null. */
const wedgeOf = (direction) => direction.querySelector(":scope > direction-type > wedge");

/** <direction> que cierra el regulador que empieza en `startDirection` (en la parte), o null. */
function wedgeStop(startDirection) {
  const number = wedgeOf(startDirection).getAttribute("number") || "1";
  const directions = [...startDirection.closest("part").querySelectorAll("direction")];
  return (
    directions.slice(directions.indexOf(startDirection) + 1).find((direction) => {
      const wedge = wedgeOf(direction);
      return (
        wedge?.getAttribute("type") === "stop" && (wedge.getAttribute("number") || "1") === number
      );
    }) || null
  );
}

/**
 * Regulador (`type`: "crescendo" o "diminuendo") de principio a fin del compás.
 * Si el compás ya empieza un regulador, cambia su tipo (o lo quita si es el mismo).
 */
export function setHairpin(measure, type, staff = "1") {
  if (type !== "crescendo" && type !== "diminuendo") return false;
  const existing = [...measure.querySelectorAll(":scope > direction")].find(
    (direction) => wedgeOf(direction)?.getAttribute("type") !== "stop" && wedgeOf(direction)
  );
  if (existing) {
    const wedge = wedgeOf(existing);
    if (wedge.getAttribute("type") === type) {
      wedgeStop(existing)?.remove();
      existing.remove();
    } else {
      wedge.setAttribute("type", type);
    }
    return true;
  }
  const first = firstTimedChild(measure);
  if (!first) return false;
  const wedge = (wedgeType) => {
    const el = element(measure, "wedge");
    el.setAttribute("type", wedgeType);
    el.setAttribute("number", "1");
    return el;
  };
  measure.insertBefore(makeDirection(measure, "below", [wedge(type)], { staff }), first);
  insertBeforeRightBarline(measure, makeDirection(measure, "below", [wedge("stop")], { staff }));
  return true;
}

/** Alarga hasta el final del compás siguiente el regulador que empieza en `direction`. */
function extendHairpin(measure, direction) {
  const stop = wedgeStop(direction);
  const measures = measuresOf(measure.parentNode);
  const stopMeasure = stop ? stop.closest("measure") : measure;
  const next = measures[measures.indexOf(stopMeasure) + 1];
  if (!next) return false;
  const newStop = stop || makeDirection(measure, "below", []);
  if (!stop) {
    const wedge = element(measure, "wedge");
    wedge.setAttribute("type", "stop");
    wedge.setAttribute("number", wedgeOf(direction).getAttribute("number") || "1");
    const type = element(measure, "direction-type");
    type.appendChild(wedge);
    newStop.appendChild(type);
  }
  insertBeforeRightBarline(next, newStop);
  return true;
}

/** Añade `el` al final del compás, antes de la barra de la derecha si la hay. */
function insertBeforeRightBarline(measure, el) {
  const right = rightBarline(measure);
  measure.insertBefore(el, right || null);
}

/** Nombre del salto de un <direction> (clave de JUMPS) o null. */
function jumpOf(direction) {
  const type = direction.querySelector(":scope > direction-type > *");
  if (!type) return null;
  if (type.tagName === "segno") return "segno";
  if (type.tagName === "coda") return "coda";
  if (type.tagName !== "words") return null;
  const text = type.textContent.trim().toLowerCase();
  return Object.keys(JUMPS).find((key) => JUMPS[key].words?.toLowerCase() === text) || null;
}

/**
 * Salto o marca de repetición `kind` (ver JUMPS) en el compás, encima del
 * pentagrama: al principio (segno, coda) o al final (D.C., Fine…). Si el compás
 * ya lo tiene, lo quita.
 */
export function toggleJump(measure, kind) {
  const jump = JUMPS[kind];
  if (!jump) return false;
  const existing = [...measure.querySelectorAll(":scope > direction")].find(
    (direction) => jumpOf(direction) === kind
  );
  if (existing) {
    existing.remove();
    return true;
  }
  const content = jump.words
    ? element(measure, "words", jump.words)
    : element(measure, jump.symbol);
  const direction = makeDirection(measure, "above", [content], { sound: jump.sound });
  if (jump.at === "start") {
    const first = firstTimedChild(measure);
    measure.insertBefore(direction, first);
  } else {
    insertBeforeRightBarline(measure, direction);
  }
  return true;
}

// ---------------------------------------------------------------- textos y tempo

/** Indicaciones en el sitio de `anchor`: justo antes de la nota o al principio del compás. */
function directionsAt(anchor) {
  if (anchor.tagName === "note") return directionsBefore(headOf(anchor));
  const found = [];
  for (const el of anchor.children) {
    if (["note", "backup", "forward"].includes(el.tagName)) break;
    if (el.tagName === "direction") found.push(el);
  }
  return found;
}

/** Pone la indicación delante de la nota (o acorde) o al principio del compás. */
function placeDirection(anchor, direction) {
  if (anchor.tagName === "note") headOf(anchor).before(direction);
  else anchor.insertBefore(direction, firstTimedChild(anchor));
}

/** Pentagrama de la indicación: el de la nota (el compás, el primero). */
const anchorStaff = (anchor) => (anchor.tagName === "note" ? staffOf(headOf(anchor)) : "1");

/** Texto de un <direction> que solo lleva <words>, o null. */
function plainWords(direction) {
  const types = [...direction.querySelectorAll(":scope > direction-type > *")];
  return types.length && types.every((t) => t.tagName === "words")
    ? types
        .map((t) => t.textContent)
        .join(" ")
        .trim()
    : null;
}

/**
 * Texto (rit., dolce, pizz.… o uno libre) en la nota o al principio del compás
 * (Ctrl+T en MuseScore). Si ya está ahí, lo quita. `below`: debajo y en cursiva.
 */
export function toggleText(anchor, text, { below = false } = {}) {
  const value = String(text ?? "").trim();
  if (!value || value.length > 120) return false;
  const existing = directionsAt(anchor).find((direction) => plainWords(direction) === value);
  if (existing) {
    existing.remove();
    return true;
  }
  const words = element(anchor, "words", value);
  if (below) words.setAttribute("font-style", "italic");
  const direction = makeDirection(anchor, below ? "below" : "above", [words], {
    staff: anchorStaff(anchor),
  });
  placeDirection(anchor, direction);
  return true;
}

/**
 * Indicación de tempo (Alt+T en MuseScore): metrónomo `bpm` con la figura `unit`
 * (ver TEMPO_UNITS) y, si se da, un texto («Allegro»). Sustituye la que haya en
 * el mismo sitio. Lleva <sound tempo> para que se reproduzca a esa velocidad.
 */
export function setTempo(anchor, bpm, unit = "quarter", text = "") {
  const value = Number(bpm);
  const spec = TEMPO_UNITS[unit];
  if (!spec || !Number.isFinite(value) || value < 10 || value > 400) return false;
  const metronome = element(anchor, "metronome");
  metronome.appendChild(element(anchor, "beat-unit", unit.replace(".", "")));
  if (unit.endsWith(".")) metronome.appendChild(element(anchor, "beat-unit-dot"));
  metronome.appendChild(element(anchor, "per-minute", Math.round(value)));
  const contents = [];
  const label = String(text ?? "").trim();
  if (label) {
    const words = element(anchor, "words", label);
    words.setAttribute("font-weight", "bold");
    contents.push(words);
  }
  contents.push(metronome);
  const direction = makeDirection(anchor, "above", contents, {
    sound: { tempo: Math.round(value * spec.quarters * 100) / 100 },
  });
  const existing = directionsAt(anchor).find((d) =>
    d.querySelector(":scope > direction-type > metronome")
  );
  if (existing) existing.replaceWith(direction);
  else placeDirection(anchor, direction);
  return true;
}

// ---------------------------------------------------------------- barras, repeticiones y casillas

/** <barline> de la izquierda del compás, o null. */
const leftBarline = (measure) =>
  [...measure.children].find(
    (el) => el.tagName === "barline" && el.getAttribute("location") === "left"
  ) || null;

/** <barline> de la derecha del compás (sin `location` también es la derecha), o null. */
const rightBarline = (measure) =>
  [...measure.children]
    .reverse()
    .find(
      (el) => el.tagName === "barline" && (el.getAttribute("location") || "right") === "right"
    ) || null;

/** <barline> del lado `side` del compás, creado si hace falta. */
function ensureBarline(measure, side) {
  const existing = side === "left" ? leftBarline(measure) : rightBarline(measure);
  if (existing) return existing;
  const barline = element(measure, "barline");
  barline.setAttribute("location", side);
  if (side === "left") {
    const first = [...measure.children].find((el) => !["print"].includes(el.tagName));
    measure.insertBefore(barline, first || null);
  } else {
    measure.appendChild(barline);
  }
  return barline;
}

/** Quita la barra si ya no lleva nada (estilo normal, sin repetición ni casilla). */
function pruneBarline(barline) {
  if (barline && barline.children.length === 0) barline.remove();
}

/** Estilo de la barra de la derecha ("regular", "double", "final", "dashed" o el de MusicXML). */
export function barlineStyle(measure) {
  const style = rightBarline(measure)?.querySelector(":scope > bar-style")?.textContent || null;
  return Object.keys(BARLINES).find((key) => BARLINES[key].style === style) || style;
}

/** Cambia la barra de la derecha del compás (ver BARLINES). */
export function setBarline(measure, kind) {
  const target = BARLINES[kind];
  if (!target || barlineStyle(measure) === kind) return false;
  const barline = ensureBarline(measure, "right");
  barline.querySelector(':scope > repeat[direction="backward"]')?.remove();
  const current = child(barline, "bar-style");
  if (target.style) {
    ensureChild(barline, "bar-style", BARLINE_ORDER).textContent = target.style;
  } else {
    current?.remove();
  }
  pruneBarline(barline);
  return true;
}

/** Si el compás empieza (`start`) o termina (`end`) una repetición. */
export function hasRepeat(measure, side) {
  return side === "start"
    ? !!leftBarline(measure)?.querySelector(':scope > repeat[direction="forward"]')
    : !!rightBarline(measure)?.querySelector(':scope > repeat[direction="backward"]');
}

/**
 * Pone o quita el signo de repetición: al principio del compás (`side` "start",
 * barra gruesa-fina con puntos) o al final ("end", fina-gruesa con puntos).
 */
export function toggleRepeat(measure, side) {
  const location = side === "start" ? "left" : "right";
  const direction = side === "start" ? "forward" : "backward";
  const barline = ensureBarline(measure, location);
  const repeat = barline.querySelector(`:scope > repeat[direction="${direction}"]`);
  const style = ensureChild(barline, "bar-style", BARLINE_ORDER);
  if (repeat) {
    repeat.remove();
    style.remove();
  } else {
    style.textContent = side === "start" ? "heavy-light" : "light-heavy";
    const el = element(measure, "repeat");
    el.setAttribute("direction", direction);
    insertOrdered(barline, el, BARLINE_ORDER);
  }
  pruneBarline(barline);
  return true;
}

/** Número de la casilla que empieza en el compás (o que continúa en él), o null. */
export function endingAt(measure) {
  const measures = measuresOf(measure.parentNode);
  for (let i = measures.indexOf(measure); i >= 0; i--) {
    const m = measures[i];
    const start = leftBarline(m)?.querySelector(':scope > ending[type="start"]');
    const stop = rightBarline(m)?.querySelector(":scope > ending");
    if (stop && m !== measure) return null; // la casilla terminó antes de este compás
    if (start) return start.getAttribute("number");
  }
  return null;
}

/** Fin de la casilla que empieza en `startMeasure` (el <ending> de cierre), o null. */
function endingStop(startMeasure) {
  const measures = measuresOf(startMeasure.parentNode);
  for (const m of measures.slice(measures.indexOf(startMeasure))) {
    const stop = rightBarline(m)?.querySelector(":scope > ending");
    if (stop) return stop;
  }
  return null;
}

/**
 * Casilla de repetición `number` (1, 2…) en el compás. Si el compás anterior
 * acaba una casilla con el mismo número, la alarga hasta este (así se hacen
 * casillas de varios compases). Si el compás ya está en una casilla, la quita.
 */
export function toggleEnding(measure, number) {
  const label = String(number);
  const measures = measuresOf(measure.parentNode);
  const index = measures.indexOf(measure);
  if (endingAt(measure) != null) return removeEnding(measure);

  const previous = measures[index - 1];
  const previousStop = previous && rightBarline(previous)?.querySelector(":scope > ending");
  const stopType = label === "1" ? "stop" : "discontinue";
  if (previousStop && previousStop.getAttribute("number") === label) {
    // Se alarga la casilla anterior: el cierre pasa a este compás.
    const barline = previousStop.parentNode;
    previousStop.remove();
    pruneBarline(barline);
  } else {
    const start = element(measure, "ending", `${label}.`);
    start.setAttribute("number", label);
    start.setAttribute("type", "start");
    insertOrdered(ensureBarline(measure, "left"), start, BARLINE_ORDER);
  }
  const stop = element(measure, "ending");
  stop.setAttribute("number", label);
  stop.setAttribute("type", stopType);
  insertOrdered(ensureBarline(measure, "right"), stop, BARLINE_ORDER);
  return true;
}

/** Quita la casilla en la que está el compás (entera, aunque ocupe varios compases). */
function removeEnding(measure) {
  const measures = measuresOf(measure.parentNode);
  let startMeasure = null;
  for (let i = measures.indexOf(measure); i >= 0 && !startMeasure; i--) {
    if (leftBarline(measures[i])?.querySelector(':scope > ending[type="start"]')) {
      startMeasure = measures[i];
    }
  }
  if (!startMeasure) return false;
  const stop = endingStop(startMeasure);
  if (stop) {
    const barline = stop.parentNode;
    stop.remove();
    pruneBarline(barline);
  }
  const start = leftBarline(startMeasure).querySelector(':scope > ending[type="start"]');
  const barline = start.parentNode;
  start.remove();
  pruneBarline(barline);
  return true;
}

// ---------------------------------------------------------------- clave, armadura y compás

/** <attributes> del principio del compás (antes de la primera nota), creado si hace falta. */
function startAttributes(measure) {
  const first = firstTimedChild(measure);
  const existing = [...measure.children].find(
    (el) =>
      el.tagName === "attributes" &&
      (!first || el.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)
  );
  if (existing) return existing;
  const attributes = element(measure, "attributes");
  measure.insertBefore(attributes, first || null);
  return attributes;
}

/** <clef> del pentagrama `staff` en un <attributes>, o null. */
const clefIn = (attributes, staff) =>
  [...attributes.querySelectorAll(":scope > clef")].find(
    (clef) => (clef.getAttribute("number") || "1") === staff
  ) || null;

/** Clave vigente al empezar `measure` en el pentagrama `staff`: `{ sign, line, octave }`. */
export function clefAt(measure, staff = "1", { before = false } = {}) {
  let clef = { sign: "G", line: 2, octave: 0 };
  for (const m of measuresOf(measure.parentNode)) {
    if (before && m === measure) break;
    for (const attributes of m.querySelectorAll(":scope > attributes")) {
      const el = clefIn(attributes, staff);
      if (el) {
        clef = {
          sign: child(el, "sign")?.textContent || "G",
          line: Number(child(el, "line")?.textContent) || 2,
          octave: Number(child(el, "clef-octave-change")?.textContent) || 0,
        };
      }
    }
    if (m === measure) break;
  }
  return clef;
}

/** Grado diatónico (do4 = 28) de la línea inferior del pentagrama con la clave `clef`. */
export function bottomLineStep({ sign, line, octave = 0 }) {
  const reference = { G: 4 * 7 + 4, F: 3 * 7 + 3, C: 4 * 7 }[sign] ?? 4 * 7 + 4;
  return reference - 2 * (line - 1) + 7 * octave;
}

/** Clave igual: mismo signo, línea y cambio de octava. */
const sameClef = (a, b) =>
  a.sign === b.sign && a.line === b.line && (a.octave || 0) === (b.octave || 0);

/** Compases de la parte desde `measure` hasta el anterior al próximo que cumpla `changes(m)`. */
function rangeUntilChange(measure, changes) {
  const measures = measuresOf(measure.parentNode);
  const range = [];
  for (const m of measures.slice(measures.indexOf(measure))) {
    if (m !== measure && changes(m)) break;
    range.push(m);
  }
  return range;
}

/**
 * Recalcula las alturas de un compás tal como se leen: la alteración de cada
 * nota sale de la alteración escrita (<accidental>), de las notas anteriores del
 * compás o de la armadura. Sirve cuando el OMR leyó mal la armadura o la clave:
 * los nombres de nota y las alteraciones escritas eran buenos, las alturas no.
 */
export function rereadAlters(measure) {
  const fifths = fifthsAt(measure);
  const state = {};
  for (const noteEl of measure.querySelectorAll(":scope > note")) {
    const pitch = child(noteEl, "pitch");
    if (!pitch) continue;
    const step = child(pitch, "step").textContent;
    const octave = child(pitch, "octave").textContent;
    const key = `${staffOf(noteEl)}:${step}${octave}`;
    const written = child(noteEl, "accidental")?.textContent;
    const tiedIn = noteEl.querySelector(':scope > tie[type="stop"]') && !(key in state);
    let alter;
    if (written in ACCIDENTAL_VALUES) alter = ACCIDENTAL_VALUES[written];
    else if (tiedIn) alter = Number(child(pitch, "alter")?.textContent || 0);
    else alter = key in state ? state[key] : keyAlter(step, fifths);
    writePitch(pitch, step, alter, Number(octave));
    state[key] = alter;
  }
}

/**
 * Cambia la clave del pentagrama `staff` desde el principio del compás (ver CLEFS).
 * - Con `reread` false (como MuseScore), las notas conservan su altura y se
 *   dibujan en otra posición.
 * - Con `reread` true, las notas conservan su posición en el pentagrama y cambia
 *   su altura: es lo que hace falta cuando el OMR leyó mal la clave. Se aplica
 *   hasta el siguiente cambio de clave.
 * Si la clave pedida es la que ya había antes del compás, se quita el cambio.
 */
export function setClef(measure, clefId, staff = "1", { reread = false } = {}) {
  const target = CLEFS[clefId];
  if (!target) return false;
  const wanted = { sign: target.sign, line: target.line, octave: 0 };
  const current = clefAt(measure, staff);
  if (sameClef(current, wanted)) return false;
  const range = rangeUntilChange(measure, (m) =>
    [...m.querySelectorAll(":scope > attributes")].some((a) => clefIn(a, staff))
  );

  const attributes = startAttributes(measure);
  const isFirst = measuresOf(measure.parentNode)[0] === measure;
  const previous = clefAt(measure, staff, { before: true });
  const existing = clefIn(attributes, staff);
  if (!isFirst && sameClef(previous, wanted)) {
    existing?.remove();
    if (attributes.children.length === 0) attributes.remove();
  } else {
    const clef = existing || element(measure, "clef");
    if (stavesAt(measure) > 1 || staff !== "1") clef.setAttribute("number", staff);
    clef.replaceChildren(
      element(measure, "sign", target.sign),
      element(measure, "line", target.line)
    );
    if (!existing) insertOrdered(attributes, clef, ATTRIBUTES_ORDER);
  }

  if (reread) {
    const delta = bottomLineStep(wanted) - bottomLineStep(current);
    for (const m of range) {
      for (const noteEl of m.querySelectorAll(":scope > note")) {
        const pitch = child(noteEl, "pitch");
        if (!pitch || staffOf(noteEl) !== staff) continue;
        const index =
          Number(child(pitch, "octave").textContent) * 7 +
          STEPS.indexOf(child(pitch, "step").textContent) +
          delta;
        writePitch(pitch, STEPS[((index % 7) + 7) % 7], 0, Math.floor(index / 7));
      }
      rereadAlters(m);
    }
  }
  return true;
}

/**
 * Cambia la armadura (`fifths`: + sostenidos, − bemoles) desde el compás, en todas
 * las partes. Con `reread` false las alturas se conservan y se recalculan las
 * alteraciones escritas; con `reread` true se releen las alturas con la armadura
 * nueva (el OMR leyó mal la armadura). Se aplica hasta el siguiente cambio.
 */
export function setKey(measure, fifths, { reread = false } = {}) {
  if (!Number.isInteger(fifths) || fifths < -7 || fifths > 7) return false;
  if (fifthsAt(measure) === fifths) return false;
  for (const m of measureColumn(measure)) {
    const range = rangeUntilChange(
      m,
      (other) => !!other.querySelector(":scope > attributes > key")
    );
    const attributes = startAttributes(m);
    let key = child(attributes, "key");
    if (!key) {
      key = element(m, "key");
      insertOrdered(attributes, key, ATTRIBUTES_ORDER);
    }
    key.replaceChildren(element(m, "fifths", fifths));
    for (const affected of range) {
      if (reread) rereadAlters(affected);
      refreshAccidentals(affected);
    }
  }
  return true;
}

/** Cambia la indicación de compás ("3/4") desde el compás, en todas las partes. */
export function setTimeSignature(measure, value) {
  const [beats, beatType] = String(value).split("/").map(Number);
  if (!beats || ![1, 2, 4, 8, 16, 32].includes(beatType)) return false;
  let changed = false;
  for (const m of measureColumn(measure)) {
    const attributes = startAttributes(m);
    let time = child(attributes, "time");
    const same =
      time &&
      time.getAttribute("print-object") !== "no" &&
      Number(child(time, "beats")?.textContent) === beats &&
      Number(child(time, "beat-type")?.textContent) === beatType;
    if (same) {
      if (attributes.children.length === 0) attributes.remove();
      continue;
    }
    if (!time) {
      time = element(m, "time");
      insertOrdered(attributes, time, ATTRIBUTES_ORDER);
    }
    time.removeAttribute("print-object");
    time.replaceChildren(element(m, "beats", beats), element(m, "beat-type", beatType));
    changed = true;
  }
  return changed;
}

// ---------------------------------------------------------------- compases enteros

/** Número libre para un compás nuevo junto a `number` ("12a", "12b"…). */
function freeMeasureNumber(part, number) {
  const used = new Set(measuresOf(part).map((m) => m.getAttribute("number")));
  const base = String(number).replace(/[a-z]+$/i, "");
  for (const suffix of "abcdefghijklmnopqrstuvwxyz") {
    if (!used.has(`${base}${suffix}`)) return `${base}${suffix}`;
  }
  return `${base}-${used.size}`;
}

/**
 * Inserta un compás vacío (silencio de compás) antes o después de `measure`, en
 * todas las partes, para los compases que el OMR se ha comido. No se renumeran
 * los demás (la confianza del OMR se refiere a sus números): el nuevo se llama
 * como el de al lado con una letra («12a»).
 */
export function insertMeasure(measure, { before = false } = {}) {
  const column = measureColumn(measure);
  const number = freeMeasureNumber(measure.parentNode, measure.getAttribute("number"));
  for (const m of column) {
    const fresh = element(m, "measure");
    fresh.setAttribute("number", number);
    // El compás nuevo dura lo que pide la indicación de compás vigente en `m`.
    const divisions = Number(attributeAt(m, "divisions")) || 1;
    const beats = Number(attributeAt(m, "time beats")) || 4;
    const beatType = Number(attributeAt(m, "time beat-type")) || 4;
    const duration = (beats * divisions * 4) / beatType;
    const staves = stavesAt(m);
    for (let staff = 1; staff <= staves; staff++) {
      if (staff > 1) {
        const backup = element(m, "backup");
        backup.appendChild(element(m, "duration", duration));
        fresh.appendChild(backup);
      }
      const rest = element(m, "note");
      rest.setAttribute("id", nextNoteId(m.ownerDocument));
      const restEl = element(m, "rest");
      restEl.setAttribute("measure", "yes");
      rest.append(
        restEl,
        element(m, "duration", duration),
        element(m, "voice", staff === 1 ? "1" : String((staff - 1) * 4 + 1))
      );
      if (staves > 1) rest.appendChild(element(m, "staff", staff));
      fresh.appendChild(rest);
    }
    if (before) {
      // Lo que vale desde el principio (divisiones, clave…) pasa al compás nuevo.
      const attributes = [...m.querySelectorAll(":scope > attributes")][0];
      if (measuresOf(m.parentNode)[0] === m && attributes)
        fresh.insertBefore(attributes, fresh.firstChild);
      m.parentNode.insertBefore(fresh, m);
    } else {
      m.parentNode.insertBefore(fresh, m.nextSibling);
    }
  }
  return number;
}

/**
 * Borra el compás en todas las partes (compases de más que inventa el OMR). Los
 * cambios de clave, armadura, compás y divisiones que empezaban en él pasan al
 * siguiente. Devuelve false si es el único compás.
 */
export function deleteMeasure(measure) {
  const column = measureColumn(measure);
  if (measuresOf(measure.parentNode).length < 2) return false;
  for (const m of column) {
    const measures = measuresOf(m.parentNode);
    const next = measures[measures.indexOf(m) + 1];
    if (next) {
      const moved = [...m.querySelectorAll(":scope > attributes")];
      const anchor = next.firstChild;
      for (const attributes of moved) next.insertBefore(attributes, anchor);
    }
    m.remove();
  }
  return true;
}

// ---------------------------------------------------------------- lista de marcas

/**
 * Marcas que se pueden quitar de una nota (y de su acorde): `[{ key, label }]`.
 * Se quitan con `removeNoteMark(note, key)`.
 */
export function noteMarks(noteEl) {
  const head = headOf(noteEl);
  const marks = [];
  for (const direction of directionsBefore(head)) {
    const name = dynamicOf(direction);
    if (name) marks.push({ key: `dynamic:${name}`, label: `Dinámica ${name}` });
  }
  for (const el of head.querySelectorAll(":scope > notations > articulations > *")) {
    if (ARTICULATION_NAMES[el.tagName]) {
      marks.push({ key: `articulation:${el.tagName}`, label: ARTICULATION_NAMES[el.tagName] });
    }
  }
  if (head.querySelector(":scope > notations > fermata")) {
    marks.push({ key: "fermata", label: "Calderón" });
  }
  for (const el of head.querySelectorAll(":scope > notations > ornaments > *")) {
    if (ORNAMENT_NAMES[el.tagName]) {
      marks.push({ key: `ornament:${el.tagName}`, label: ORNAMENT_NAMES[el.tagName] });
    }
  }
  if (head.querySelector(":scope > notations > arpeggiate")) {
    marks.push({ key: "arpeggio", label: "Arpegio" });
  }
  if (head.querySelector(':scope > notations > slur[type="start"]')) {
    marks.push({ key: "slur", label: "Ligadura de expresión" });
  }
  const ratio = tupletRatio(head);
  if (ratio && tupletMembers(head).length) {
    // Quitar = fundir en una figura; «Separar» = las notas vuelven a su duración normal.
    marks.push({
      key: "tuplet",
      label: tupletName(ratio.actual, ratio.normal),
      actions: ["ungroup"],
    });
  }
  return marks;
}

/**
 * Quita la marca `key` (de `noteMarks`) de la nota, o le aplica `action` (la de
 * un grupo irregular: "ungroup"). Devuelve false si no cambia nada o `{ reason }`.
 */
export function removeNoteMark(noteEl, key, action = "remove") {
  const [kind, name] = key.split(":");
  if (kind === "tuplet") return action === "ungroup" ? ungroupTuplet(noteEl) : mergeTuplet(noteEl);
  if (kind === "dynamic") return setDynamic(noteEl, name);
  if (kind === "articulation") return toggleArticulation(noteEl, name);
  if (kind === "fermata") return toggleFermata(noteEl);
  if (kind === "ornament") return toggleOrnament(noteEl, name);
  if (kind === "arpeggio") return toggleArpeggio(noteEl);
  if (kind === "slur") return toggleSlur(noteEl);
  return false;
}

/** Texto de un <direction> para la lista de marcas, o null si no se lista. */
function directionLabel(direction) {
  const dynamic = dynamicOf(direction);
  if (dynamic) return `Dinámica ${dynamic}`;
  const wedge = wedgeOf(direction);
  if (wedge) {
    const type = wedge.getAttribute("type");
    if (type === "crescendo") return "Regulador cresc.";
    if (type === "diminuendo") return "Regulador dim.";
    return null; // el final del regulador se quita con su principio
  }
  const jump = jumpOf(direction);
  if (jump) return JUMPS[jump].label;
  const words = direction.querySelector(":scope > direction-type > words")?.textContent.trim();
  const metronome = direction.querySelector(":scope > direction-type > metronome");
  if (metronome) {
    const unit = child(metronome, "beat-unit")?.textContent;
    const dotted = child(metronome, "beat-unit-dot") ? "." : "";
    const name = TEMPO_UNITS[`${unit}${dotted}`]?.label.toLowerCase() || unit;
    const perMinute = child(metronome, "per-minute")?.textContent;
    return `Tempo${words ? ` ${words}` : ""} (${name} = ${perMinute})`;
  }
  if (words) return `Texto «${words}»`;
  return null;
}

/**
 * Marcas que se pueden quitar o cambiar de un compás (en la parte de `measure`):
 * `[{ key, label, actions }]`. `actions` son las acciones extra que admite
 * ("invert" y "extend" para un regulador). Se aplican con `measureMarkAction`.
 */
export function measureMarks(measure) {
  const marks = [];
  const style = barlineStyle(measure);
  if (style && style !== "regular" && !hasRepeat(measure, "end")) {
    marks.push({ key: "barline", label: `Barra ${BARLINES[style]?.label.toLowerCase() || style}` });
  }
  if (hasRepeat(measure, "start"))
    marks.push({ key: "repeat:start", label: "Inicio de repetición" });
  if (hasRepeat(measure, "end")) marks.push({ key: "repeat:end", label: "Fin de repetición" });
  const ending = endingAt(measure);
  if (ending != null) marks.push({ key: "ending", label: `Casilla ${ending}ª` });
  [...measure.querySelectorAll(":scope > direction")].forEach((direction, index) => {
    const label = directionLabel(direction);
    if (!label) return;
    const wedge = wedgeOf(direction);
    marks.push({
      key: `direction:${index}`,
      label,
      actions: wedge ? ["invert", "extend"] : [],
    });
  });
  const isFirst = measuresOf(measure.parentNode)[0] === measure;
  if (!isFirst) {
    for (const attributes of measure.querySelectorAll(":scope > attributes")) {
      for (const clef of attributes.querySelectorAll(":scope > clef")) {
        const found = Object.values(CLEFS).find(
          (c) =>
            c.sign === child(clef, "sign")?.textContent &&
            c.line === Number(child(clef, "line")?.textContent)
        );
        marks.push({
          key: `clef:${clef.getAttribute("number") || "1"}`,
          label: `Cambio a clave de ${found?.label || child(clef, "sign")?.textContent}`,
        });
      }
      if (child(attributes, "key")) marks.push({ key: "key", label: "Cambio de armadura" });
      if (child(attributes, "time")) marks.push({ key: "time", label: "Cambio de compás" });
    }
  }
  return marks;
}

/**
 * Aplica `action` ("remove", "invert" o "extend") a la marca `key` de
 * `measureMarks(measure)`. Las de armadura y compás se quitan en todas las partes.
 */
export function measureMarkAction(measure, key, action = "remove") {
  const [kind, value] = key.split(":");
  if (kind === "barline") return setBarline(measure, "regular");
  if (kind === "repeat") return hasRepeat(measure, value) && toggleRepeat(measure, value);
  if (kind === "ending") return removeEnding(measure);
  if (kind === "direction") {
    const direction = [...measure.querySelectorAll(":scope > direction")][Number(value)];
    if (!direction) return false;
    const wedge = wedgeOf(direction);
    if (wedge && action === "invert") {
      wedge.setAttribute(
        "type",
        wedge.getAttribute("type") === "crescendo" ? "diminuendo" : "crescendo"
      );
      return true;
    }
    if (wedge && action === "extend") return extendHairpin(measure, direction);
    if (wedge) wedgeStop(direction)?.remove();
    direction.remove();
    return true;
  }
  if (kind === "clef") {
    let changed = false;
    for (const attributes of measure.querySelectorAll(":scope > attributes")) {
      const clef = clefIn(attributes, value);
      if (clef) {
        clef.remove();
        changed = true;
      }
      if (attributes.children.length === 0) attributes.remove();
    }
    return changed;
  }
  if (kind === "key" || kind === "time") {
    let changed = false;
    for (const m of measureColumn(measure)) {
      for (const attributes of m.querySelectorAll(":scope > attributes")) {
        const el = child(attributes, kind);
        if (el) {
          el.remove();
          changed = true;
        }
        if (attributes.children.length === 0) attributes.remove();
      }
      if (kind === "key") refreshAccidentals(m);
    }
    return changed;
  }
  return false;
}

/**
 * Resumen de las marcas de un compás (para la firma de compás: saber si el
 * usuario lo ha tocado). Incluye indicaciones, barras y notaciones de las notas.
 */
export function marksSignature(measure) {
  const parts = [];
  for (const el of measure.children) {
    if (el.tagName === "direction") {
      parts.push(`d:${directionLabel(el) || ""}:${wedgeOf(el)?.getAttribute("type") || ""}`);
    } else if (el.tagName === "barline") {
      parts.push(
        `b:${el.getAttribute("location") || "right"}:${[...el.children]
          .map(
            (c) =>
              `${c.tagName}${c.getAttribute("direction") || ""}${c.getAttribute("number") || ""}${c.getAttribute("type") || ""}${c.tagName === "bar-style" ? c.textContent : ""}`
          )
          .join(",")}`
      );
    } else if (el.tagName === "note") {
      const marks = [...el.querySelectorAll(":scope > notations > *")]
        .filter((n) => n.tagName !== "tied" && n.tagName !== "tuplet")
        .map((n) =>
          n.tagName === "articulations"
            ? [...n.children].map((a) => a.tagName).join("+")
            : `${n.tagName}${n.getAttribute("type") || ""}`
        );
      if (marks.length) parts.push(`n:${marks.join(",")}`);
    }
  }
  return parts.join(" ");
}

/**
 * Firma de cada compás con sus notas (`measureSignatures`) y sus marcas: los
 * compases cuya firma cambia respecto a la salida del OMR cuentan como corregidos.
 */
export function fullSignatures(xmlDoc) {
  const signatures = measureSignatures(xmlDoc);
  for (const part of xmlDoc.querySelectorAll("part")) {
    for (const measure of measuresOf(part)) {
      const marks = marksSignature(measure);
      const number = measure.getAttribute("number");
      if (marks) signatures.set(number, `${signatures.get(number) || ""} ~ ${marks}`);
    }
  }
  return signatures;
}
