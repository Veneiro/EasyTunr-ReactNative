import {
  describeNote,
  findInferredTime,
  findNote,
  firstTime,
  parseScore,
  scoreMeasures,
  serializeScore,
  setTime,
  transposeNote,
} from "../scoreModel";

const note = (step, octave, { alter, accidental, type = "quarter" } = {}) => `
  <note>
    <pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${octave}</octave></pitch>
    <duration>1</duration><voice>1</voice><type>${type}</type>
    ${accidental ? `<accidental>${accidental}</accidental>` : ""}
  </note>`;

const rest = `<note><rest/><duration>1</duration><voice>1</voice><type>quarter</type></note>`;

const score = (measures, { hiddenTime = false } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Melodía</part-name></score-part></part-list>
  <part id="P1">
    ${measures
      .map(
        (content, i) =>
          `<measure number="${i + 1}">${
            i === 0
              ? `<attributes><divisions>1</divisions><time${hiddenTime ? ' print-object="no"' : ""}><beats>2</beats><beat-type>4</beat-type></time></attributes>`
              : ""
          }${content}</measure>`
      )
      .join("")}
  </part>
</score-partwise>`;

const pitchOf = (noteEl) =>
  `${noteEl.querySelector("step").textContent}${noteEl.querySelector("alter")?.textContent || ""}/${noteEl.querySelector("octave").textContent}`;

describe("parseScore / serializeScore", () => {
  it("numera las notas con ids internos", () => {
    const doc = parseScore(score([note("C", 4) + rest, note("D", 4)]));
    expect([...doc.querySelectorAll("note")].map((n) => n.getAttribute("id"))).toEqual([
      "en0",
      "en1",
      "en2",
    ]);
    expect(findNote(doc, "en2")).not.toBeNull();
    expect(findNote(doc, null)).toBeNull();
  });

  it("no guarda los ids internos al serializar ni toca el documento abierto", () => {
    const doc = parseScore(score([note("C", 4)]));
    const text = serializeScore(doc);
    expect(text).not.toContain('id="en0"');
    expect(text).toContain("<step>C</step>");
    expect(findNote(doc, "en0")).not.toBeNull();
  });

  it("lanza un error si el XML está mal formado", () => {
    expect(() => parseScore("<score-partwise><part>")).toThrow("no está bien formado");
  });

  it("devuelve los compases de la primera parte en orden", () => {
    const doc = parseScore(score([note("C", 4), note("D", 4), note("E", 4)]));
    expect(scoreMeasures(doc).map((m) => m.getAttribute("number"))).toEqual(["1", "2", "3"]);
  });
});

describe("transposeNote", () => {
  const transpose = (xmlNote, delta) => {
    const noteEl = parseScore(score([xmlNote])).querySelector("note");
    const changed = transposeNote(noteEl, delta);
    return { noteEl, changed };
  };

  it.each([
    [note("C", 4), 1, "C1/4"],
    [note("C", 4), 2, "D/4"],
    [note("E", 4), 1, "F/4"],
    [note("B", 4), 1, "C/5"],
    [note("C", 4), -1, "B/3"],
    [note("D", 4), -1, "C1/4"],
    [note("F", 4, { alter: 1 }), 1, "G/4"],
    [note("B", 4, { alter: -1 }), 1, "B/4"],
    [note("C", 4), 12, "C/5"],
  ])(
    "%#: sube/baja semitonos con la octava y la alteración correctas",
    (xmlNote, delta, expected) => {
      const { noteEl, changed } = transpose(xmlNote, delta);
      expect(changed).toBe(true);
      expect(pitchOf(noteEl)).toBe(expected);
    }
  );

  it("quita la alteración escrita, que ya no corresponde", () => {
    const { noteEl } = transpose(note("F", 4, { alter: 1, accidental: "sharp" }), 1);
    expect(noteEl.querySelector("accidental")).toBeNull();
  });

  it("no cambia los silencios", () => {
    const { noteEl, changed } = transpose(rest, 1);
    expect(changed).toBe(false);
    expect(noteEl.querySelector("rest")).not.toBeNull();
  });
});

describe("describeNote", () => {
  it("describe compás, altura y figura", () => {
    const doc = parseScore(score([rest, note("F", 4, { alter: 1, type: "eighth" })]));
    expect(describeNote(findNote(doc, "en1"))).toBe("compás 2 · F♯4 · eighth");
    expect(describeNote(findNote(doc, "en0"))).toBe("compás 1 · silencio · quarter");
  });
});

describe("indicación de compás", () => {
  it("detecta el compás deducido por el motor (no impreso)", () => {
    expect(findInferredTime(parseScore(score([rest], { hiddenTime: true })))).toBe("2/4");
    expect(findInferredTime(parseScore(score([rest])))).toBeNull();
  });

  it("setTime cambia el compás y lo hace visible", () => {
    const doc = parseScore(score([rest], { hiddenTime: true }));
    setTime(firstTime(doc), "3/4");
    expect(firstTime(doc).querySelector("beats").textContent).toBe("3");
    expect(firstTime(doc).getAttribute("print-object")).toBeNull();
    expect(findInferredTime(doc)).toBeNull();
  });
});
