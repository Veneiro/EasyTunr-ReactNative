/**
 * Marcas que no son notas (scoreMarks.js): dinámicas, reguladores,
 * articulaciones, ligaduras de expresión, barras, repeticiones, casillas,
 * saltos, clave, armadura, compás e insertar/borrar compases.
 */
import { EditHistory, editElement } from "../editHistory";
import {
  clefAt,
  deleteMeasure,
  endingAt,
  fullSignatures,
  hasRepeat,
  insertMeasure,
  measureMarkAction,
  measureMarks,
  noteMarks,
  removeNoteMark,
  setBarline,
  setClef,
  setDynamic,
  setHairpin,
  setKey,
  setTimeSignature,
  toggleArticulation,
  toggleEnding,
  toggleFermata,
  toggleJump,
  toggleRepeat,
  toggleSlur,
} from "../scoreMarks";
import {
  findNote,
  measureLengthChecks,
  parseScore,
  scoreMeasures,
  serializeScore,
} from "../scoreModel";

/** Partitura de una parte en 2/4 con `measures` (contenido de cada compás). */
const score = (measures, { fifths = 0 } = {}) => `
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Melodía</part-name></score-part></part-list>
  <part id="P1">${measures
    .map(
      (content, i) =>
        `<measure number="${i + 1}">${
          i === 0
            ? `<attributes><divisions>2</divisions><key><fifths>${fifths}</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`
            : ""
        }${content}</measure>`
    )
    .join("")}
  </part>
</score-partwise>`;

/** Negra `step``octave` con alteración y alteración escrita opcionales. */
const q = (step, octave, { alter, acc } = {}) =>
  `<note><pitch><step>${step}</step>${alter != null ? `<alter>${alter}</alter>` : ""}<octave>${octave}</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type>${acc ? `<accidental>${acc}</accidental>` : ""}</note>`;

const TWO = q("C", 5) + q("D", 5);
const doc = (measures = [TWO, TWO, TWO], options) => parseScore(score(measures, options));
const measure = (xmlDoc, index) => scoreMeasures(xmlDoc)[index];
const pitches = (m) =>
  [...m.querySelectorAll("note pitch")].map(
    (p) =>
      `${p.querySelector("step").textContent}${p.querySelector("alter")?.textContent || ""}${p.querySelector("octave").textContent}`
  );

describe("marcas de una nota", () => {
  it("dinámica: se pone antes de la nota, se cambia y, si es la misma, se quita", () => {
    const xmlDoc = doc();
    const note = findNote(xmlDoc, "en1");
    expect(setDynamic(note, "p")).toBe(true);
    const direction = note.previousElementSibling;
    expect(direction.tagName).toBe("direction");
    expect(direction.querySelector("dynamics > p")).not.toBeNull();
    expect(setDynamic(note, "ff")).toBe(true);
    expect(note.previousElementSibling.querySelector("dynamics > ff")).not.toBeNull();
    expect(noteMarks(note)).toEqual([{ key: "dynamic:ff", label: "Dinámica ff" }]);
    expect(setDynamic(note, "ff")).toBe(true);
    expect(xmlDoc.querySelector("direction")).toBeNull();
    expect(setDynamic(note, "xyz")).toBe(false);
  });

  it("articulaciones y calderón en el orden del esquema, y se quitan por su clave", () => {
    const note = findNote(doc(), "en0");
    toggleArticulation(note, "staccato");
    toggleArticulation(note, "accent");
    toggleFermata(note);
    expect(
      [...note.querySelectorAll("notations > articulations > *")].map((a) => a.tagName)
    ).toEqual(["staccato", "accent"]);
    expect(noteMarks(note).map((m) => m.key)).toEqual([
      "articulation:staccato",
      "articulation:accent",
      "fermata",
    ]);
    removeNoteMark(note, "articulation:staccato");
    removeNoteMark(note, "articulation:accent");
    removeNoteMark(note, "fermata");
    // No quedan <notations> ni <articulations> vacíos.
    expect(note.querySelector("notations")).toBeNull();
  });

  it("ligadura de expresión hasta la nota siguiente (aunque esté en otro compás)", () => {
    const xmlDoc = doc();
    const last = findNote(xmlDoc, "en1");
    expect(toggleSlur(last)).toBe(true);
    expect(last.querySelector('slur[type="start"]').getAttribute("number")).toBe("1");
    expect(findNote(xmlDoc, "en2").querySelector('slur[type="stop"]')).not.toBeNull();
    expect(toggleSlur(last)).toBe(true);
    expect(xmlDoc.querySelector("slur")).toBeNull();
    // La última nota de la partitura no tiene a quién ligarse.
    expect(toggleSlur(findNote(xmlDoc, "en5"))).toBe(false);
  });
});

describe("indicaciones del compás", () => {
  it("regulador de principio a fin del compás: cambiar de tipo, invertir, alargar y quitar", () => {
    const xmlDoc = doc();
    const first = measure(xmlDoc, 0);
    expect(setHairpin(first, "crescendo")).toBe(true);
    const wedges = () => [...xmlDoc.querySelectorAll("wedge")].map((w) => w.getAttribute("type"));
    expect(wedges()).toEqual(["crescendo", "stop"]);
    expect(first.firstElementChild.nextElementSibling.tagName).toBe("direction"); // tras <attributes>
    expect(first.lastElementChild.querySelector("wedge").getAttribute("type")).toBe("stop");

    const [mark] = measureMarks(first);
    expect(mark).toEqual({
      key: "direction:0",
      label: "Regulador cresc.",
      actions: ["invert", "extend"],
    });
    measureMarkAction(first, mark.key, "invert");
    expect(wedges()).toEqual(["diminuendo", "stop"]);
    measureMarkAction(first, mark.key, "extend");
    expect(measure(xmlDoc, 1).querySelector('wedge[type="stop"]')).not.toBeNull();
    expect(first.querySelector('wedge[type="stop"]')).toBeNull();
    measureMarkAction(first, mark.key);
    expect(wedges()).toEqual([]);
  });

  it("saltos: segno al principio, D.C. al Fine al final con su <sound>", () => {
    const xmlDoc = doc();
    const m = measure(xmlDoc, 2);
    toggleJump(m, "segno");
    toggleJump(m, "dcFine");
    expect(m.firstElementChild.querySelector("segno")).not.toBeNull();
    expect(m.lastElementChild.querySelector("words").textContent).toBe("D.C. al Fine");
    expect(m.lastElementChild.querySelector("sound").getAttribute("dacapo")).toBe("yes");
    expect(measureMarks(m).map((mark) => mark.label)).toEqual(["Segno", "D.C. al Fine"]);
    toggleJump(m, "segno");
    expect(m.querySelector("segno")).toBeNull();
  });

  it("las indicaciones no cuentan en la duración del compás", () => {
    const xmlDoc = doc();
    setHairpin(measure(xmlDoc, 0), "diminuendo");
    toggleJump(measure(xmlDoc, 0), "fine");
    setDynamic(findNote(xmlDoc, "en0"), "mf");
    expect(measureLengthChecks(xmlDoc).get("1")).toEqual({ ok: true, reason: null });
  });
});

describe("barras, repeticiones y casillas", () => {
  it("barra doble o final a la derecha, y vuelta a la normal sin dejar <barline> vacío", () => {
    const xmlDoc = doc();
    const m = measure(xmlDoc, 2);
    expect(setBarline(m, "final")).toBe(true);
    expect(m.lastElementChild.outerHTML).toBe(
      '<barline location="right"><bar-style>light-heavy</bar-style></barline>'
    );
    expect(setBarline(m, "final")).toBe(false);
    expect(measureMarks(m)).toEqual([{ key: "barline", label: "Barra final" }]);
    setBarline(m, "regular");
    expect(m.querySelector("barline")).toBeNull();
  });

  it("repeticiones: inicio a la izquierda, fin a la derecha", () => {
    const xmlDoc = doc();
    toggleRepeat(measure(xmlDoc, 0), "start");
    toggleRepeat(measure(xmlDoc, 1), "end");
    const left = measure(xmlDoc, 0).querySelector('barline[location="left"]');
    expect(left.querySelector("bar-style").textContent).toBe("heavy-light");
    expect(left.querySelector("repeat").getAttribute("direction")).toBe("forward");
    expect(hasRepeat(measure(xmlDoc, 1), "end")).toBe(true);
    measureMarkAction(measure(xmlDoc, 1), "repeat:end");
    expect(measure(xmlDoc, 1).querySelector("barline")).toBeNull();
  });

  it("casillas: la 1ª en dos compases seguidos se une; la 2ª queda abierta", () => {
    const xmlDoc = doc([TWO, TWO, TWO, TWO]);
    toggleEnding(measure(xmlDoc, 1), 1);
    toggleEnding(measure(xmlDoc, 2), 1);
    expect(endingAt(measure(xmlDoc, 1))).toBe("1");
    expect(endingAt(measure(xmlDoc, 2))).toBe("1");
    expect(xmlDoc.querySelectorAll('ending[type="start"]')).toHaveLength(1);
    expect(measure(xmlDoc, 1).querySelector('barline[location="right"]')).toBeNull();
    toggleEnding(measure(xmlDoc, 3), 2);
    expect(measure(xmlDoc, 3).querySelector('ending[type="discontinue"]')).not.toBeNull();
    expect(endingAt(measure(xmlDoc, 0))).toBeNull();
    // Quitar desde cualquier compás quita la casilla entera.
    measureMarkAction(measure(xmlDoc, 2), "ending");
    expect(endingAt(measure(xmlDoc, 1))).toBeNull();
    expect(endingAt(measure(xmlDoc, 3))).toBe("2");
  });
});

describe("clave, armadura y compás", () => {
  it("cambio de clave conservando las alturas (como MuseScore) y quitarlo", () => {
    const xmlDoc = doc();
    const m = measure(xmlDoc, 1);
    expect(setClef(m, "bass")).toBe(true);
    expect(clefAt(m)).toEqual({ sign: "F", line: 4, octave: 0 });
    expect(clefAt(measure(xmlDoc, 2))).toEqual({ sign: "F", line: 4, octave: 0 });
    expect(pitches(m)).toEqual(["C5", "D5"]);
    expect(measureMarks(m)).toEqual([{ key: "clef:1", label: "Cambio a clave de Fa" }]);
    measureMarkAction(m, "clef:1");
    expect(clefAt(measure(xmlDoc, 2))).toEqual({ sign: "G", line: 2, octave: 0 });
    expect(m.querySelector("attributes")).toBeNull();
  });

  it("releer con otra clave: las notas conservan su posición (el OMR leyó mal la clave)", () => {
    // En clave de sol, la 3.ª línea es Si4; en clave de fa es Re3.
    const xmlDoc = doc([q("B", 4) + q("C", 5), q("B", 4) + q("F", 5, { alter: 1, acc: "sharp" })]);
    setClef(measure(xmlDoc, 0), "bass", "1", { reread: true });
    expect(pitches(measure(xmlDoc, 0))).toEqual(["D3", "E3"]);
    // La alteración escrita se conserva: el Fa♯ de la 5.ª línea pasa a La♯3.
    expect(pitches(measure(xmlDoc, 1))).toEqual(["D3", "A13"]);
  });

  it("armadura: conservar alturas recalcula las alteraciones escritas; releer cambia las alturas", () => {
    const kept = doc([q("F", 5) + q("G", 5)]);
    setKey(measure(kept, 0), 1);
    expect(pitches(measure(kept, 0))).toEqual(["F5", "G5"]);
    expect(measure(kept, 0).querySelector("accidental").textContent).toBe("natural");

    const reread = doc([q("F", 5) + q("F", 5, { alter: 0, acc: "natural" })]);
    setKey(measure(reread, 0), 1, { reread: true });
    expect(pitches(measure(reread, 0))).toEqual(["F15", "F5"]);
  });

  it("cambio de compás a mitad de la obra: las comprobaciones de duración lo usan", () => {
    const xmlDoc = doc();
    expect(setTimeSignature(measure(xmlDoc, 1), "3/4")).toBe(true);
    expect(measure(xmlDoc, 1).querySelector("time beats").textContent).toBe("3");
    expect(measureLengthChecks(xmlDoc).get("2").ok).toBe(false); // dos negras en 3/4
    expect(measureLengthChecks(xmlDoc).get("1").ok).toBe(true);
    expect(setTimeSignature(measure(xmlDoc, 1), "3/5")).toBe(false);
  });
});

describe("compases enteros", () => {
  it("insertar un compás vacío que cuadra, con un número libre", () => {
    const xmlDoc = doc();
    expect(insertMeasure(measure(xmlDoc, 0))).toBe("1a");
    expect(scoreMeasures(xmlDoc).map((m) => m.getAttribute("number"))).toEqual([
      "1",
      "1a",
      "2",
      "3",
    ]);
    expect(insertMeasure(measure(xmlDoc, 0))).toBe("1b");
    const fresh = measure(xmlDoc, 1);
    expect(fresh.querySelector('rest[measure="yes"]')).not.toBeNull();
    expect(fresh.querySelector("note").getAttribute("id")).toMatch(/^en\d+$/);
    expect(measureLengthChecks(xmlDoc).get("1b")).toBeUndefined(); // silencio de compás: no se mide
  });

  it("insertar antes del primero: las divisiones y la clave pasan al nuevo", () => {
    const xmlDoc = doc();
    insertMeasure(measure(xmlDoc, 0), { before: true });
    expect(measure(xmlDoc, 0).querySelector("attributes divisions")).not.toBeNull();
    expect(measureLengthChecks(xmlDoc).get("1").ok).toBe(true);
  });

  it("borrar un compás conserva lo que empezaba en él", () => {
    const xmlDoc = doc();
    expect(deleteMeasure(measure(xmlDoc, 0))).toBe(true);
    expect(scoreMeasures(xmlDoc).map((m) => m.getAttribute("number"))).toEqual(["2", "3"]);
    expect(measure(xmlDoc, 0).querySelector("attributes divisions").textContent).toBe("2");
    expect(measureLengthChecks(xmlDoc).get("2").ok).toBe(true);
    deleteMeasure(measure(xmlDoc, 0));
    expect(deleteMeasure(measure(xmlDoc, 0))).toBe(false); // el último no se borra
  });
});

describe("con el historial y la firma de compás", () => {
  it("cada marca se deshace y se rehace como cualquier edición", () => {
    const xmlDoc = doc();
    const history = new EditHistory();
    const before = serializeScore(xmlDoc);
    history.execute(
      editElement(xmlDoc.documentElement, () => setKey(measure(xmlDoc, 1), -2), "armadura")
    );
    history.execute(editElement(measure(xmlDoc, 2), (m) => toggleRepeat(m, "end"), "repetición"));
    const after = serializeScore(xmlDoc);
    history.undo();
    history.undo();
    expect(serializeScore(xmlDoc)).toBe(before);
    history.redo();
    history.redo();
    expect(serializeScore(xmlDoc)).toBe(after);
  });

  it("tocar las marcas de un compás cambia su firma (cuenta como corregido)", () => {
    const xmlDoc = doc();
    const original = fullSignatures(xmlDoc);
    setDynamic(findNote(xmlDoc, "en2"), "p");
    const now = fullSignatures(xmlDoc);
    expect(now.get("2")).not.toBe(original.get("2"));
    expect(now.get("1")).toBe(original.get("1"));
  });
});
