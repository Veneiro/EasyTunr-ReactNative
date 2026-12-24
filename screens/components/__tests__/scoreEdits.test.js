/**
 * Ediciones de la partitura (duración, alteraciones, insertar y borrar) y su
 * deshacer/rehacer a través de EditHistory.
 */
import { EditHistory, editElement } from "../editHistory";
import {
  adjacentNote,
  chordNeighbour,
  deleteNote,
  drawnNotesByVoice,
  findNote,
  parseScore,
  removeWithTime,
  respellNote,
  serializeScore,
  setAlter,
  setDuration,
  stepDiatonic,
  tieTarget,
  toggleTie,
  transposeNote,
} from "../scoreModel";

/** Partitura de una parte con `measures` (contenido de cada compás) y armadura `fifths`. */
const score = (measures, { fifths = 0, divisions = 2 } = {}) => `
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Melodía</part-name></score-part></part-list>
  <part id="P1">${measures
    .map(
      (content, i) =>
        `<measure number="${i + 1}">${
          i === 0
            ? `<attributes><divisions>${divisions}</divisions><key><fifths>${fifths}</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time></attributes>`
            : ""
        }${content}</measure>`
    )
    .join("")}
  </part>
</score-partwise>`;

const n = (
  step,
  octave,
  { alter, dur = 2, type = "quarter", beams = [], chord = false, acc } = {}
) =>
  `<note>${chord ? "<chord/>" : ""}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${octave}</octave></pitch><duration>${dur}</duration><voice>1</voice><type>${type}</type>${acc ? `<accidental>${acc}</accidental>` : ""}${beams.map((b, i) => `<beam number="${i + 1}">${b}</beam>`).join("")}</note>`;
const r = (dur = 2, type = "quarter") =>
  `<note><rest/><duration>${dur}</duration><voice>1</voice><type>${type}</type></note>`;

const notes = (doc) => [...doc.querySelectorAll("note")];
const text = (el, tag) => el.querySelector(tag)?.textContent ?? null;
const beamsOf = (el) => [...el.querySelectorAll("beam")].map((b) => b.textContent);

describe("setDuration", () => {
  it("cambia figura y duración según las divisiones", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4)]));
    expect(setDuration(findNote(doc, "en0"), "eighth")).toBe(true);
    expect(text(findNote(doc, "en0"), "type")).toBe("eighth");
    expect(text(findNote(doc, "en0"), "duration")).toBe("1");
  });

  it("pone y quita puntillos", () => {
    const doc = parseScore(score([n("C", 4)]));
    setDuration(findNote(doc, "en0"), "quarter", 1);
    expect(findNote(doc, "en0").querySelectorAll("dot")).toHaveLength(1);
    expect(text(findNote(doc, "en0"), "duration")).toBe("3");
    setDuration(findNote(doc, "en0"), "quarter", 0);
    expect(findNote(doc, "en0").querySelectorAll("dot")).toHaveLength(0);
  });

  it("multiplica las divisiones de toda la parte si la figura no cabe", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4), n("E", 4, { dur: 4, type: "half" })]));
    setDuration(findNote(doc, "en0"), "32nd"); // 1/8 de negra con 2 divisiones → hay que pasar a 8
    expect(doc.querySelector("divisions").textContent).toBe("8");
    expect(text(findNote(doc, "en0"), "duration")).toBe("1");
    expect(text(findNote(doc, "en1"), "duration")).toBe("8");
    expect(text(findNote(doc, "en2"), "duration")).toBe("16");
  });

  it("cambia todas las notas del acorde", () => {
    const doc = parseScore(score([n("C", 4) + n("E", 4, { chord: true })]));
    setDuration(findNote(doc, "en1"), "half");
    expect(notes(doc).map((el) => text(el, "type"))).toEqual(["half", "half"]);
  });

  it("al alargar una corchea quita su barra y repara las de sus vecinas", () => {
    const eighth = (step, beam) => n(step, 4, { dur: 1, type: "eighth", beams: [beam] });
    const doc = parseScore(
      score([
        eighth("C", "begin") +
          eighth("D", "continue") +
          eighth("E", "continue") +
          eighth("F", "end"),
      ])
    );
    setDuration(findNote(doc, "en0"), "quarter");
    expect(notes(doc).map(beamsOf)).toEqual([[], ["begin"], ["continue"], ["end"]]);
  });

  it("no hace nada si la figura es la misma", () => {
    const doc = parseScore(score([n("C", 4)]));
    expect(setDuration(findNote(doc, "en0"), "quarter")).toBe(false);
  });
});

describe("alteraciones", () => {
  it("setAlter escribe la alteración y la quita al volver a natural", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4)]));
    setAlter(findNote(doc, "en0"), 1);
    expect(text(findNote(doc, "en0"), "alter")).toBe("1");
    expect(text(findNote(doc, "en0"), "accidental")).toBe("sharp");
    setAlter(findNote(doc, "en0"), 0);
    expect(findNote(doc, "en0").querySelector("alter, accidental")).toBeNull();
  });

  it("respeta la armadura: Fa♯ en Sol mayor no lleva alteración y Fa natural sí", () => {
    const doc = parseScore(
      score([n("F", 4, { alter: 1 }) + n("F", 4, { alter: 1 })], { fifths: 1 })
    );
    setAlter(findNote(doc, "en0"), 0);
    expect(text(findNote(doc, "en0"), "accidental")).toBe("natural");
    // La siguiente Fa♯ necesita ahora su sostenido (la anterior lo anuló en el compás).
    expect(text(findNote(doc, "en1"), "accidental")).toBe("sharp");
  });

  it("transponer escribe el sostenido que antes se perdía", () => {
    const doc = parseScore(score([n("C", 4)]));
    transposeNote(findNote(doc, "en0"), 1);
    expect(text(findNote(doc, "en0"), "accidental")).toBe("sharp");
  });

  it("no cambia nada en un silencio", () => {
    const doc = parseScore(score([r()]));
    expect(setAlter(findNote(doc, "en0"), 1)).toBe(false);
  });
});

describe("deleteNote / removeWithTime", () => {
  it("borrar una nota la cambia por un silencio de la misma duración", () => {
    const doc = parseScore(score([n("C", 4, { acc: "sharp", alter: 1 }) + n("D", 4)]));
    expect(deleteNote(findNote(doc, "en0"))).toBe("en0");
    const rest = findNote(doc, "en0");
    expect(rest.querySelector("rest")).not.toBeNull();
    expect(rest.querySelector("pitch, accidental")).toBeNull();
    expect(text(rest, "duration")).toBe("2");
  });

  it("un silencio no se borra (como en MuseScore)", () => {
    const doc = parseScore(score([r() + n("D", 4)]));
    expect(deleteNote(findNote(doc, "en0"))).toBe(false);
    expect(notes(doc)).toHaveLength(2);
  });

  it("removeWithTime quita el acorde o el silencio con su tiempo", () => {
    const doc = parseScore(score([n("C", 4) + n("E", 4, { chord: true }) + r() + n("D", 4)]));
    expect(removeWithTime(findNote(doc, "en1"))).toBe("en2");
    expect(removeWithTime(findNote(doc, "en2"))).toBe("en3");
    expect(notes(doc).map((el) => el.getAttribute("id"))).toEqual(["en3"]);
  });

  it("removeWithTime acorta el <backup> para que la otra voz siga en su sitio", () => {
    const doc = parseScore(
      score([
        n("C", 5) +
          n("D", 5) +
          "<backup><duration>4</duration></backup>" +
          n("C", 3, { dur: 4, type: "half" }),
      ])
    );
    removeWithTime(findNote(doc, "en1"));
    expect(doc.querySelector("backup duration").textContent).toBe("2");
  });

  it("borrar la nota principal de un acorde deja la siguiente como principal", () => {
    const doc = parseScore(
      score([n("C", 4) + n("E", 4, { chord: true }) + n("G", 4, { chord: true })])
    );
    expect(deleteNote(findNote(doc, "en0"))).toBe("en1");
    expect(findNote(doc, "en1").querySelector("chord")).toBeNull();
    expect(findNote(doc, "en2").querySelector("chord")).not.toBeNull();
  });

  it("adjacentNote recorre las notas sin entrar en los acordes", () => {
    const doc = parseScore(score([n("C", 4) + n("E", 4, { chord: true }) + n("D", 4)]));
    expect(adjacentNote(findNote(doc, "en0"), 1).getAttribute("id")).toBe("en2");
    expect(adjacentNote(findNote(doc, "en2"), -1).getAttribute("id")).toBe("en0");
    expect(adjacentNote(findNote(doc, "en0"), -1)).toBeNull();
  });
});

describe("altura: grados, enarmonías y acordes", () => {
  it("stepDiatonic sube un grado con la alteración de la armadura", () => {
    const doc = parseScore(score([n("E", 4) + n("B", 4)], { fifths: 1 }));
    stepDiatonic(findNote(doc, "en0"), 1);
    expect([text(findNote(doc, "en0"), "step"), text(findNote(doc, "en0"), "alter")]).toEqual([
      "F",
      "1",
    ]);
    stepDiatonic(findNote(doc, "en1"), 1); // Si4 → Do5
    expect([text(findNote(doc, "en1"), "step"), text(findNote(doc, "en1"), "octave")]).toEqual([
      "C",
      "5",
    ]);
  });

  it("respellNote alterna Do♯ y Re♭, y Mi y Fa♭", () => {
    const doc = parseScore(score([n("C", 4, { alter: 1 }) + n("E", 4)]));
    respellNote(findNote(doc, "en0"));
    expect([text(findNote(doc, "en0"), "step"), text(findNote(doc, "en0"), "alter")]).toEqual([
      "D",
      "-1",
    ]);
    respellNote(findNote(doc, "en0"));
    expect([text(findNote(doc, "en0"), "step"), text(findNote(doc, "en0"), "alter")]).toEqual([
      "C",
      "1",
    ]);
    respellNote(findNote(doc, "en1"));
    expect([text(findNote(doc, "en1"), "step"), text(findNote(doc, "en1"), "alter")]).toEqual([
      "F",
      "-1",
    ]);
  });

  it("chordNeighbour va a la nota de arriba o de abajo del acorde", () => {
    const doc = parseScore(
      score([n("E", 4) + n("C", 4, { chord: true }) + n("G", 4, { chord: true })])
    );
    expect(chordNeighbour(findNote(doc, "en0"), 1).getAttribute("id")).toBe("en2");
    expect(chordNeighbour(findNote(doc, "en0"), -1).getAttribute("id")).toBe("en1");
    expect(chordNeighbour(findNote(doc, "en2"), 1)).toBeNull();
  });
});

describe("ligaduras", () => {
  it("liga con la siguiente nota de la misma altura, aunque esté en el compás siguiente", () => {
    const doc = parseScore(score([n("C", 4) + n("G", 4), n("G", 4)]));
    expect(tieTarget(findNote(doc, "en0"))).toBeNull();
    expect(toggleTie(findNote(doc, "en0"))).toBe(false);
    expect(toggleTie(findNote(doc, "en1"))).toBe(true);
    expect(findNote(doc, "en1").querySelector('tie[type="start"]')).not.toBeNull();
    expect(findNote(doc, "en1").querySelector('notations > tied[type="start"]')).not.toBeNull();
    expect(findNote(doc, "en2").querySelector('tie[type="stop"]')).not.toBeNull();
  });

  it("volver a pulsar quita la ligadura de las dos notas", () => {
    const doc = parseScore(score([n("C", 4) + n("C", 4)]));
    toggleTie(findNote(doc, "en0"));
    toggleTie(findNote(doc, "en0"));
    expect(doc.querySelector("tie, tied, notations")).toBeNull();
  });
});

describe("drawnNotesByVoice", () => {
  it("agrupa por voz y cuenta los silencios invisibles (el editor los dibuja en gris)", () => {
    const hidden = '<note print-object="no"><rest/><duration>2</duration><voice>1</voice></note>';
    const doc = parseScore(score([n("C", 4) + hidden + n("D", 4)]));
    const [voice] = drawnNotesByVoice(doc.querySelector("measure"));
    expect(voice.map((el) => el.getAttribute("id"))).toEqual(["en0", "en1", "en2"]);
  });
});

describe("deshacer ediciones que tocan el compás o la parte", () => {
  it("deshace una transposición, un cambio de divisiones y un borrado en cualquier orden", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4), n("E", 4, { dur: 4, type: "half" })]));
    const history = new EditHistory();
    const states = [serializeScore(doc)];

    // 1. Transponer la primera nota (comando sobre la nota).
    history.execute(editElement(findNote(doc, "en0"), (el) => transposeNote(el, 2), "altura"));
    states.push(serializeScore(doc));
    // 2. Fusa en la segunda (comando sobre la parte: cambian las divisiones).
    const part = doc.querySelector("part");
    history.execute(editElement(part, () => setDuration(findNote(doc, "en1"), "32nd"), "duración"));
    states.push(serializeScore(doc));
    // 3. Quitar la segunda con su tiempo (comando sobre el compás).
    const measure = findNote(doc, "en0").closest("measure");
    history.execute(editElement(measure, () => removeWithTime(findNote(doc, "en1")), "quitar"));
    states.push(serializeScore(doc));
    // 4. Volver a transponer la primera: su nodo ya no es el original (el compás se restauró).
    history.execute(editElement(findNote(doc, "en0"), (el) => transposeNote(el, 1), "altura"));
    states.push(serializeScore(doc));

    for (let i = states.length - 2; i >= 0; i--) {
      history.undo();
      expect(serializeScore(doc)).toBe(states[i]);
    }
    for (let i = 1; i < states.length; i++) {
      history.redo();
      expect(serializeScore(doc)).toBe(states[i]);
    }
  });
});
