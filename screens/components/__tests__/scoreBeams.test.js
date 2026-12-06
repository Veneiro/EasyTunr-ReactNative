/**
 * Barras de unión automáticas, relleno que se gasta al corregir una figura y
 * compases corregidos (dejan de avisar de las dudas del motor).
 */
import { writeAtCursor } from "../scoreInput";
import { combineDoubts, measureDoubts } from "../scoreConfidence";
import {
  autoBeam,
  findNote,
  measureLengthChecks,
  measureSignatures,
  parseScore,
  scoreMeasures,
  serializeScore,
  setDuration,
  transposeNote,
} from "../scoreModel";

const score = (measures, time = "2/4") => {
  const [beats, beatType] = time.split("/");
  return `
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">${measures
    .map(
      (content, i) =>
        `<measure number="${i + 1}">${
          i === 0
            ? `<attributes><divisions>4</divisions><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time></attributes>`
            : ""
        }${content}</measure>`
    )
    .join("")}
  </part>
</score-partwise>`;
};

const DURATIONS = { quarter: 4, eighth: 2, "16th": 1 };
const n = (step, type = "eighth", beams = []) =>
  `<note><pitch><step>${step}</step><octave>5</octave></pitch><duration>${DURATIONS[type]}</duration><voice>1</voice><type>${type}</type>${beams
    .map((b, i) => `<beam number="${i + 1}">${b}</beam>`)
    .join("")}</note>`;
const r = (type = "eighth") =>
  `<note><rest/><duration>${DURATIONS[type]}</duration><voice>1</voice><type>${type}</type></note>`;
const forward = (dur) => `<forward><duration>${dur}</duration></forward>`;

const beams = (doc) =>
  [...doc.querySelectorAll("note")].map((el) =>
    [...el.querySelectorAll("beam")].map((b) => b.textContent).join("+")
  );

describe("autoBeam", () => {
  it("une las corcheas de cada parte del compás (2/4: de negra en negra)", () => {
    const doc = parseScore(score([n("C") + n("D") + n("E") + n("F")]));
    autoBeam(scoreMeasures(doc)[0]);
    expect(beams(doc)).toEqual(["begin", "end", "begin", "end"]);
  });

  it("en 6/8 agrupa de tres en tres", () => {
    const doc = parseScore(score([n("C") + n("D") + n("E") + n("F") + n("G") + n("A")], "6/8"));
    autoBeam(scoreMeasures(doc)[0]);
    expect(beams(doc)).toEqual(["begin", "continue", "end", "begin", "continue", "end"]);
  });

  it("los silencios cortan el grupo y las semicorcheas llevan segunda barra", () => {
    const doc = parseScore(score([r() + n("D") + n("E", "16th") + n("F", "16th") + n("G")]));
    autoBeam(scoreMeasures(doc)[0]);
    expect(beams(doc)).toEqual(["", "", "begin+begin", "continue+end", "end"]);
  });

  it("no toca los grupos que ya estaban unidos (lo que leyó el OMR)", () => {
    const doc = parseScore(
      score([
        n("C", "eighth", ["begin"]) +
          n("D", "eighth", ["continue"]) +
          n("E", "eighth", ["continue"]) +
          n("F", "eighth", ["end"]),
      ])
    );
    autoBeam(scoreMeasures(doc)[0]);
    expect(beams(doc)).toEqual(["begin", "continue", "continue", "end"]);
  });

  it("las corcheas escritas en el modo escritura salen unidas", () => {
    const doc = parseScore(score([r("quarter") + r("quarter")]));
    let cursor = { part: 0, measure: 0, voice: "1", onset: 0 };
    for (const step of ["C", "D"]) {
      cursor = writeAtCursor(doc, cursor, { pitch: { step }, type: "eighth" }).cursor;
    }
    expect(beams(doc)).toEqual(["begin", "end", ""]);
  });
});

describe("corregir una figura gasta el relleno del OMR", () => {
  it("al alargar una nota, el relleno invisible de detrás se acorta y el compás deja de avisar", () => {
    // El OMR leyó una corchea donde había una negra y rellenó lo que faltaba.
    const doc = parseScore(
      score([n("C", "quarter") + n("D") + forward(2), n("E", "quarter") + n("F", "quarter")])
    );
    expect(measureLengthChecks(doc).get("1").ok).toBe(false);
    setDuration(findNote(doc, "en1"), "quarter");
    expect(scoreMeasures(doc)[0].querySelector("forward")).toBeNull();
    expect(measureLengthChecks(doc).get("1")).toEqual({ ok: true, reason: null });
  });

  it("si no hay relleno, alargar sí descuadra el compás (y se avisa)", () => {
    const doc = parseScore(
      score([n("C", "quarter") + n("D", "quarter"), n("E", "quarter") + n("F", "quarter")])
    );
    setDuration(findNote(doc, "en1"), "half");
    expect(measureLengthChecks(doc).get("1").ok).toBe(false);
  });
});

describe("compases corregidos", () => {
  const confidence = {
    aligned: true,
    measures: [{ number: "1", bar: 0.99, symbols: [{ cls: "note_eighth", p: 0.4 }] }],
  };

  it("la firma cambia al corregir el compás pero no al cambiar solo las divisiones", () => {
    const doc = parseScore(
      score([n("C", "quarter") + n("D", "quarter"), n("E", "quarter") + n("F", "quarter")])
    );
    const original = measureSignatures(doc);
    setDuration(findNote(doc, "en2"), "16th"); // en el compás 2; multiplica las divisiones de toda la parte
    setDuration(findNote(doc, "en2"), "quarter");
    expect(measureSignatures(doc)).toEqual(original);
    transposeNote(findNote(doc, "en0"), 1);
    expect(measureSignatures(doc).get("1")).not.toBe(original.get("1"));
    expect(measureSignatures(doc).get("2")).toBe(original.get("2"));
  });

  it("tras guardar y volver a abrir, comparando con el original del OMR solo cambia lo corregido", () => {
    const omr = score([
      n("C", "quarter") + n("D", "quarter"),
      n("E", "quarter") + n("F", "quarter"),
    ]);
    const doc = parseScore(omr);
    transposeNote(findNote(doc, "en3"), 2);
    const reopened = measureSignatures(parseScore(serializeScore(doc))); // versión guardada
    const original = measureSignatures(parseScore(omr));
    const edited = [...reopened].filter(([k, v]) => original.get(k) !== v).map(([k]) => k);
    expect(edited).toEqual(["2"]);
  });

  it("en un compás corregido no se avisa de los símbolos dudosos del motor", () => {
    const doubts = measureDoubts(confidence);
    expect(combineDoubts(["1"], doubts, new Map()).get("1").level).toBe("symbols");
    expect(combineDoubts(["1"], doubts, new Map(), new Set(["1"])).has("1")).toBe(false);
    // Pero la duración se sigue comprobando.
    const lengths = new Map([["1", { ok: false, reason: "duración" }]]);
    expect(combineDoubts(["1"], doubts, lengths, new Set(["1"])).get("1")).toEqual({
      level: "length",
      reasons: ["duración"],
    });
  });
});
