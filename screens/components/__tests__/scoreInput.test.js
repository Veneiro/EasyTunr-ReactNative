/**
 * Modo de escritura (como el "note input" de MuseScore): cursor, sobrescribir,
 * insertar, acordes e intervalos.
 */
import { EditHistory, editElement } from "../editHistory";
import {
  addChordNote,
  addInterval,
  cursorAt,
  measureEvents,
  planWrite,
  resolveCursor,
  stepCursor,
  writeAtCursor,
} from "../scoreInput";
import {
  findNote,
  measureLengthChecks,
  parseScore,
  scoreMeasures,
  serializeScore,
} from "../scoreModel";

// 2/4 con 2 divisiones por negra (el compás completo dura 4), Sol mayor opcional.
const score = (measures, { fifths = 0 } = {}) => `
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">${measures
    .map(
      (content, i) =>
        `<measure number="${i + 1}">${
          i === 0
            ? `<attributes><divisions>2</divisions><key><fifths>${fifths}</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time></attributes>`
            : ""
        }${content}</measure>`
    )
    .join("")}
  </part>
</score-partwise>`;

const n = (step, octave, { dur = 2, type = "quarter", voice = 1, chord = false } = {}) =>
  `<note>${chord ? "<chord/>" : ""}<pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${dur}</duration><voice>${voice}</voice><type>${type}</type></note>`;
const r = (dur = 2, type = "quarter") =>
  `<note><rest/><duration>${dur}</duration><voice>1</voice><type>${type}</type></note>`;
const hiddenRest = (dur) =>
  `<note print-object="no"><rest/><duration>${dur}</duration><voice>1</voice></note>`;
const forward = (dur) => `<forward><duration>${dur}</duration></forward>`;

/** Contenido de un compás como texto corto: "C5:quarter r:eighth fwd:1 …". */
function summary(doc, number) {
  const measure = scoreMeasures(doc)[number - 1];
  return [...measure.children]
    .filter((el) => el.tagName !== "attributes")
    .map((el) => {
      const duration = el.querySelector("duration")?.textContent;
      if (el.tagName !== "note") return `${el.tagName}:${duration}`;
      const pitch = el.querySelector("pitch");
      const name = pitch
        ? `${pitch.querySelector("step").textContent}${{ 1: "#", "-1": "b" }[pitch.querySelector("alter")?.textContent] || ""}${pitch.querySelector("octave").textContent}`
        : el.getAttribute("print-object") === "no"
          ? "hidden"
          : "r";
      const dots = el.querySelectorAll("dot").length ? "." : "";
      const chord = el.querySelector("chord") ? "+" : "";
      return `${chord}${name}:${el.querySelector("type")?.textContent ?? duration}${dots}`;
    })
    .join(" ");
}

const cursor = (measure = 0, onset = 0, voice = "1") => ({ part: 0, measure, voice, onset });

describe("measureEvents", () => {
  it("lista notas, silencios y relleno con su inicio, sin contar las notas de acorde", () => {
    const doc = parseScore(
      score([n("C", 4) + n("E", 4, { chord: true }) + hiddenRest(1) + forward(1)])
    );
    const events = measureEvents(scoreMeasures(doc)[0]);
    expect(events.map((e) => [e.el.tagName, e.onset, e.padding])).toEqual([
      ["note", 0, false],
      ["note", 2, true],
      ["forward", 3, true],
    ]);
  });

  it("asigna un <forward> sin voz a la voz de la nota que lo sigue", () => {
    const doc = parseScore(
      score([
        n("C", 5) +
          n("D", 5) +
          "<backup><duration>4</duration></backup>" +
          forward(2) +
          n("C", 3, { voice: 2 }),
      ])
    );
    const events = measureEvents(scoreMeasures(doc)[0]);
    expect(events.map((e) => [e.voice, e.onset])).toEqual([
      ["1", 0],
      ["1", 2],
      ["2", 0],
      ["2", 2],
    ]);
  });
});

describe("cursor", () => {
  it("cursorAt da compás, voz e inicio en negras", () => {
    const doc = parseScore(
      score([n("C", 4) + n("D", 4), n("E", 4, { dur: 1, type: "eighth" }) + n("F", 4)])
    );
    expect(cursorAt(findNote(doc, "en3"))).toEqual(cursor(1, 0.5));
  });

  it("stepCursor recorre los elementos y salta de compás", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4), n("E", 4, { dur: 4, type: "half" })]));
    let c = cursor(0, 0);
    c = stepCursor(doc, c, 1);
    expect(c).toEqual(cursor(0, 1));
    c = stepCursor(doc, c, 1);
    expect(c).toEqual(cursor(1, 0));
    expect(stepCursor(doc, c, -1)).toEqual(cursor(0, 1));
    expect(stepCursor(doc, c, 1)).toBeNull();
  });

  it("en un compás corto el cursor puede quedarse al final para seguir escribiendo", () => {
    const doc = parseScore(score([n("C", 4), n("D", 4, { dur: 4, type: "half" })]));
    const end = stepCursor(doc, cursor(0, 0), 1);
    expect(end).toEqual(cursor(0, 1));
    expect(resolveCursor(doc, end).event).toBeNull();
  });
});

describe("writeAtCursor (sobrescribir)", () => {
  it("cambia la nota de la misma figura conservándola (y respeta la armadura)", () => {
    const doc = parseScore(score([n("E", 5) + n("D", 5)], { fifths: 1 }));
    const result = writeAtCursor(doc, cursor(0, 1), { pitch: { step: "F" }, type: "quarter" });
    expect(result.noteId).toBe("en1");
    expect(summary(doc, 1)).toBe("E5:quarter F#5:quarter");
  });

  it("elige la octava más cercana a la nota anterior", () => {
    const doc = parseScore(score([n("B", 4) + r()]));
    writeAtCursor(doc, cursor(0, 1), { pitch: { step: "C" }, type: "quarter" });
    expect(summary(doc, 1)).toBe("B4:quarter C5:quarter");
  });

  it("una figura más corta deja un silencio con lo que sobra y avanza el cursor", () => {
    const doc = parseScore(score([n("C", 4, { dur: 4, type: "half" }), r(4, "half")]));
    const result = writeAtCursor(doc, cursor(0, 0), { pitch: { step: "D" }, type: "eighth" });
    expect(summary(doc, 1)).toBe("D4:eighth r:eighth r:quarter");
    expect(result.cursor).toEqual(cursor(0, 0.5));
  });

  it("una figura más larga pisa las notas siguientes", () => {
    const doc = parseScore(
      score([
        n("C", 4, { dur: 1, type: "eighth" }) + n("D", 4, { dur: 1, type: "eighth" }) + n("E", 4),
      ])
    );
    writeAtCursor(doc, cursor(0, 0), { pitch: { step: "G" }, type: "quarter", dots: 1 });
    expect(summary(doc, 1)).toBe("G3:quarter. r:eighth");
  });

  it("escribe sobre el relleno invisible del OMR y deja relleno con lo que sobra", () => {
    const doc = parseScore(score([n("C", 5) + forward(2), n("D", 5) + hiddenRest(2)]));
    writeAtCursor(doc, cursor(0, 1), { pitch: { step: "E" }, type: "eighth" });
    expect(summary(doc, 1)).toBe("C5:quarter E5:eighth forward:1");
    writeAtCursor(doc, cursor(1, 1), { pitch: { step: "F" }, type: "quarter" });
    expect(summary(doc, 2)).toBe("D5:quarter F5:quarter");
    // El compás 2 ya no tiene relleno: deja de avisarse.
    expect(measureLengthChecks(doc).get("2").ok).toBe(true);
  });

  it("al completar el compás el cursor pasa al siguiente", () => {
    const doc = parseScore(score([n("C", 4) + r(), r(4, "half")]));
    const result = writeAtCursor(doc, cursor(0, 1), { pitch: { step: "D" }, type: "quarter" });
    expect(result.cursor).toEqual(cursor(1, 0));
  });

  it("en un compás corto escribe al final; si no cabe, avisa sin tocar nada", () => {
    const doc = parseScore(score([n("C", 4), n("D", 4, { dur: 4, type: "half" })]));
    const before = serializeScore(doc);
    expect(planWrite(doc, cursor(0, 1), { type: "half" }).reason).toBe(
      "No cabe en el compás: solo quedan 1 partes."
    );
    expect(writeAtCursor(doc, cursor(0, 1), { pitch: { step: "E" }, type: "half" })).toBe(false);
    expect(serializeScore(doc)).toBe(before);
    writeAtCursor(doc, cursor(0, 1), { pitch: { step: "E" }, type: "quarter" });
    expect(summary(doc, 1)).toBe("C4:quarter E4:quarter");
  });

  it("escribe silencios", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4)]));
    writeAtCursor(doc, cursor(0, 0), { pitch: null, type: "quarter" });
    expect(summary(doc, 1)).toBe("r:quarter D4:quarter");
  });

  it("una semifusa multiplica las divisiones de la parte (planWrite lo avisa)", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4)]));
    expect(planWrite(doc, cursor(0, 0), { type: "64th" }).rescale).toBe(true);
    writeAtCursor(doc, cursor(0, 0), { pitch: { step: "E" }, type: "64th" });
    expect(doc.querySelector("divisions").textContent).toBe("16");
    expect(summary(doc, 1)).toBe("E4:64th r:64th r:32nd r:16th r:eighth D4:quarter");
  });

  it("al alargar la primera voz se ajusta el <backup> para que la segunda siga en su sitio", () => {
    const doc = parseScore(
      score([
        n("C", 5) +
          "<backup><duration>2</duration></backup>" +
          n("C", 3, { dur: 4, type: "half", voice: 2 }),
      ])
    );
    writeAtCursor(doc, cursor(0, 1), { pitch: { step: "D" }, type: "quarter" });
    expect(summary(doc, 1)).toBe("C5:quarter D5:quarter backup:4 C3:half");
  });
});

describe("writeAtCursor (insertar)", () => {
  it("mete la nota delante sin pisar nada; el compás se alarga y se avisa", () => {
    const doc = parseScore(score([n("C", 4) + n("E", 4), n("F", 4, { dur: 4, type: "half" })]));
    const result = writeAtCursor(doc, cursor(0, 1), {
      pitch: { step: "D" },
      type: "quarter",
      insert: true,
    });
    expect(summary(doc, 1)).toBe("C4:quarter D4:quarter E4:quarter");
    // El cursor sigue en la nota que había (ahora un tiempo más tarde).
    expect(resolveCursor(doc, result.cursor).event.el.querySelector("step").textContent).toBe("E");
    expect(measureLengthChecks(doc).get("1").ok).toBe(false);
  });
});

describe("acordes e intervalos", () => {
  it("addChordNote añade la nota por encima de la más aguda del acorde", () => {
    const doc = parseScore(score([n("C", 4) + n("E", 4, { chord: true }) + n("D", 4)]));
    expect(addChordNote(findNote(doc, "en0"), "C")).toBe("en3");
    expect(summary(doc, 1)).toBe("C4:quarter +E4:quarter +C5:quarter D4:quarter");
  });

  it("addInterval añade una tercera o una quinta dentro de la armadura", () => {
    const doc = parseScore(score([n("D", 4)], { fifths: 1 }));
    addInterval(findNote(doc, "en0"), 3);
    addInterval(findNote(doc, "en0"), 3);
    expect(summary(doc, 1)).toBe("D4:quarter +F#4:quarter +A4:quarter");
  });

  it("en un silencio no hace nada", () => {
    const doc = parseScore(score([r()]));
    expect(addChordNote(findNote(doc, "en0"), "C")).toBe(false);
  });
});

describe("deshacer lo escrito", () => {
  it("cada nota escrita es un paso de deshacer, también si cambian las divisiones", () => {
    const doc = parseScore(score([n("C", 4) + n("D", 4), r(4, "half")]));
    const history = new EditHistory();
    const states = [serializeScore(doc)];
    let c = cursor(0, 0);
    for (const [step, type] of [
      ["E", "eighth"],
      ["F", "32nd"],
      ["G", "eighth"],
    ]) {
      const plan = planWrite(doc, c, { type });
      const measure = resolveCursor(doc, c).measure;
      const target = plan.rescale ? measure.parentNode : measure;
      const command = editElement(
        target,
        () => writeAtCursor(doc, c, { pitch: { step }, type }),
        step
      );
      expect(history.execute(command)).toBe(true);
      c = command.result.cursor;
      states.push(serializeScore(doc));
    }
    for (let i = states.length - 2; i >= 0; i--) {
      history.undo();
      expect(serializeScore(doc)).toBe(states[i]);
    }
  });
});
