/**
 * Comprobación de la duración de los compases, unión de compases y avisos
 * combinados (confianza del motor + duración).
 */
import { EditHistory, editElement } from "../editHistory";
import { combineDoubts, issueKey, measureDoubts, measureIssues } from "../scoreConfidence";
import {
  measureLength,
  measureLengthChecks,
  measurePadding,
  mergeMeasureWithNext,
  parseScore,
  scoreMeasures,
  serializeScore,
} from "../scoreModel";

// 2/4 con 4 divisiones por negra: el compás completo dura 8.
const score = (measures, { parts = 1 } = {}) => `
<score-partwise version="4.0">
  <part-list>${Array.from({ length: parts }, (_, p) => `<score-part id="P${p + 1}"><part-name>P${p + 1}</part-name></score-part>`).join("")}</part-list>
  ${Array.from(
    { length: parts },
    (_, p) =>
      `<part id="P${p + 1}">${measures
        .map(
          (content, i) =>
            `<measure number="${i + 1}">${
              i === 0
                ? "<attributes><divisions>4</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>"
                : ""
            }${content}</measure>`
        )
        .join("")}</part>`
  ).join("")}
</score-partwise>`;

const note = (dur, step = "C") =>
  `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration><voice>1</voice><type>quarter</type></note>`;
const hiddenRest = (dur) =>
  `<note print-object="no"><rest/><duration>${dur}</duration><voice>1</voice></note>`;
const forward = (dur) => `<forward><duration>${dur}</duration></forward>`;
const measureRest = `<note><rest measure="yes"/><duration>8</duration><voice>1</voice></note>`;

const measure = (doc, number) =>
  scoreMeasures(doc).find((m) => m.getAttribute("number") === String(number));
const check = (doc, number) => measureLengthChecks(doc).get(String(number));

describe("measureLength", () => {
  it("suma las duraciones sin contar las notas de acorde", () => {
    const doc = parseScore(
      score([note(4) + note(4).replace("<pitch>", "<chord/><pitch>") + note(4)])
    );
    expect(measureLength(measure(doc, 1))).toBe(8);
  });

  it("con varias voces toma la más larga (backup)", () => {
    const doc = parseScore(
      score([note(4) + note(4) + "<backup><duration>8</duration></backup>" + note(2)])
    );
    expect(measureLength(measure(doc, 1))).toBe(8);
  });

  it("un silencio de compás entero vale por el compás que haga falta", () => {
    expect(measureLength(measure(parseScore(score([measureRest])), 1))).toBeNull();
  });
});

describe("measureLengthChecks", () => {
  it("da por bueno el compás completo", () => {
    const doc = parseScore(score([note(4) + note(4), note(8)]));
    expect(check(doc, 1)).toEqual({ ok: true, reason: null });
  });

  it("avisa de lo que sobra o falta, en partes del compás", () => {
    const doc = parseScore(score([note(4), note(4) + note(4) + note(2), note(8)]));
    expect(check(doc, 2).reason).toBe("La duración no cuadra: tiene 2,5 de 2 partes (sobra 0,5).");
    // El primero más corto es una anacrusa: no se avisa.
    expect(check(doc, 1).ok).toBe(true);
  });

  it("avisa de un compás corto en medio pero no del último", () => {
    const doc = parseScore(score([note(8), note(6), note(4)]));
    expect(check(doc, 2).reason).toContain("falta 0,5");
    expect(check(doc, 3).ok).toBe(true);
  });

  it("un compás que solo cuadra gracias al relleno invisible del OMR no está bien", () => {
    const doc = parseScore(score([note(8), note(4) + hiddenRest(4), forward(8), note(8)]));
    expect(measurePadding(measure(doc, 2))).toBe(4);
    expect(check(doc, 2).reason).toBe(
      "Puede que falten notas: el motor ha rellenado 1 de 2 partes con un silencio invisible."
    );
    expect(check(doc, 3).ok).toBe(false);
  });

  it("en compases con varias voces <forward> no cuenta como relleno", () => {
    const doc = parseScore(
      score([
        note(8),
        note(8) + "<backup><duration>8</duration></backup>" + forward(4) + note(4),
        note(8),
      ])
    );
    expect(measurePadding(measure(doc, 2))).toBe(0);
    expect(check(doc, 2).ok).toBe(true);
  });
});

describe("mergeMeasureWithNext", () => {
  it("une el compás con el siguiente, quita la barra y el relleno, y conserva los números", () => {
    // Un compás de 2/4 partido por una barra falsa, con relleno en cada trozo (como copisteria).
    const doc = parseScore(
      score([
        note(8),
        note(4) +
          hiddenRest(4) +
          '<barline location="right"><bar-style>regular</bar-style></barline>',
        forward(4) + note(4, "D"),
        note(8),
      ])
    );
    expect(mergeMeasureWithNext(measure(doc, 2))).toBe(true);
    expect(scoreMeasures(doc).map((m) => m.getAttribute("number"))).toEqual(["1", "2", "4"]);
    const merged = measure(doc, 2);
    expect(merged.querySelector("barline, forward, note[print-object='no']")).toBeNull();
    expect([...merged.querySelectorAll("step")].map((s) => s.textContent)).toEqual(["C", "D"]);
    expect(check(doc, 2).ok).toBe(true);
  });

  it("une el mismo compás en todas las partes", () => {
    const doc = parseScore(score([note(8), note(4), note(4)], { parts: 2 }));
    mergeMeasureWithNext(measure(doc, 2));
    for (const part of doc.querySelectorAll("part")) {
      expect(part.querySelectorAll("measure")).toHaveLength(2);
    }
  });

  it("no hace nada con el último compás", () => {
    const doc = parseScore(score([note(8), note(8)]));
    expect(mergeMeasureWithNext(measure(doc, 2))).toBe(false);
  });

  it("se deshace con el historial (comando sobre la partitura entera)", () => {
    const doc = parseScore(score([note(8), note(4) + hiddenRest(4), forward(4) + note(4)]));
    const original = serializeScore(doc);
    const history = new EditHistory();
    history.execute(
      editElement(doc.documentElement, () => mergeMeasureWithNext(measure(doc, 2)), "unir")
    );
    expect(scoreMeasures(doc)).toHaveLength(2);
    history.undo();
    expect(serializeScore(doc)).toBe(original);
    history.redo();
    expect(scoreMeasures(doc)).toHaveLength(2);
  });
});

describe("measureDoubts / combineDoubts", () => {
  const confidence = {
    aligned: true,
    measures: [
      { number: "1", bar: 0.99, symbols: [{ cls: "note_quarter", p: 0.95 }] },
      { number: "2", bar: 0.05, symbols: [] },
      {
        number: "3",
        bar: 0.98,
        symbols: [
          { cls: "note_16th", p: 0.52 },
          { cls: "rest_8th", p: 0.7 },
        ],
      },
    ],
  };

  it("measureDoubts separa barras dudosas y símbolos dudosos", () => {
    const doubts = measureDoubts(confidence);
    expect([...doubts.keys()]).toEqual(["2", "3"]);
    expect(doubts.get("2").bar).toContain("5 %");
    expect(doubts.get("3").symbols).toBe("Símbolos dudosos: nota (52 %), silencio (70 %).");
  });

  it("measureDoubts no da nada sin confianza o si no cuadra con el MusicXML", () => {
    expect(measureDoubts(null).size).toBe(0);
    expect(measureDoubts({ ...confidence, aligned: false }).size).toBe(0);
  });

  it("combineDoubts ordena por compás y pone primero lo más grave", () => {
    const lengths = new Map([
      ["1", { ok: false, reason: "duración" }],
      ["2", { ok: false, reason: "duración" }],
    ]);
    const combined = combineDoubts(["1", "2", "3"], measureDoubts(confidence), lengths);
    expect([...combined.keys()]).toEqual(["1", "2", "3"]);
    expect(combined.get("2")).toEqual({
      level: "length",
      reasons: ["duración", measureDoubts(confidence).get("2").bar],
    });
    expect(combined.get("3").level).toBe("symbols");
  });

  it("si el compás ya dura lo que debe, su barra dudosa deja de avisarse", () => {
    const lengths = new Map([["2", { ok: true, reason: null }]]);
    const combined = combineDoubts(["1", "2", "3"], measureDoubts(confidence), lengths);
    expect(combined.has("2")).toBe(false);
  });
});

describe("measureIssues (lista de avisos)", () => {
  const doubts = new Map([
    ["1", { bar: "barra", symbols: "símbolos" }],
    ["2", { bar: null, symbols: "símbolos 2" }],
  ]);
  const lengths = new Map([["1", { ok: false, reason: "duración" }]]);

  it("da un aviso por tipo, con su clave, del más grave al menos grave", () => {
    expect(measureIssues(["1", "2"], doubts, lengths)).toEqual([
      { key: "1:length", number: "1", kind: "length", text: "duración", dismissed: false },
      { key: "1:bar", number: "1", kind: "bar", text: "barra", dismissed: false },
      { key: "1:symbols", number: "1", kind: "symbols", text: "símbolos", dismissed: false },
      { key: "2:symbols", number: "2", kind: "symbols", text: "símbolos 2", dismissed: false },
    ]);
  });

  it("los descartados siguen en la lista, pero no cuentan para el sombreado", () => {
    const dismissed = new Set([issueKey("1", "length"), "2:symbols"]);
    const issues = measureIssues(["1", "2"], doubts, lengths, new Set(), dismissed);
    expect(issues.filter((issue) => issue.dismissed).map((issue) => issue.key)).toEqual([
      "1:length",
      "2:symbols",
    ]);
    const combined = combineDoubts(["1", "2"], doubts, lengths, new Set(), dismissed);
    expect(combined.get("1")).toEqual({ level: "bar", reasons: ["barra", "símbolos"] });
    expect(combined.has("2")).toBe(false);
  });
});
