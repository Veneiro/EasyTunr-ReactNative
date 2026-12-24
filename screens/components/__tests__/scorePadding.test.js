/**
 * Relleno invisible del OMR: se normaliza a silencios ocultos, se dibuja en gris
 * y se puede quitar con su tiempo.
 */
import { normalizePadding, trimPadding } from "../scoreInput";
import {
  isHiddenRest,
  measureLengthChecks,
  parseScore,
  renderableScore,
  serializeScore,
} from "../scoreModel";

// 2/4 con 4 divisiones por negra: el compás completo dura 8.
const parse = (content) =>
  parseScore(`<score-partwise version="4.0">
    <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
    <part id="P1"><measure number="1"><attributes><divisions>4</divisions>
      <time><beats>2</beats><beat-type>4</beat-type></time></attributes>${content}</measure></part>
  </score-partwise>`);
const note = (dur, voice = 1) =>
  `<note><pitch><step>C</step><octave>4</octave></pitch><duration>${dur}</duration><voice>${voice}</voice><type>quarter</type></note>`;
const hidden = (dur, voice = 1) =>
  `<note print-object="no"><rest/><duration>${dur}</duration><voice>${voice}</voice></note>`;
const forward = (dur) => `<forward><duration>${dur}</duration></forward>`;
const backup = (dur) => `<backup><duration>${dur}</duration></backup>`;

const measureOf = (doc) => doc.querySelector("measure");
const hiddenRests = (doc) => [...doc.querySelectorAll("note")].filter(isHiddenRest);
const text = (doc, selector) => doc.querySelector(selector)?.textContent;

describe("normalizePadding", () => {
  it("convierte cada <forward> en un silencio invisible con id y la misma duración", () => {
    const doc = parse(note(4) + forward(4));
    expect(normalizePadding(doc)).toBe(1);
    expect(doc.querySelector("forward")).toBeNull();
    const [rest] = hiddenRests(doc);
    expect(rest.getAttribute("id")).toBeTruthy();
    expect(rest.querySelector("duration").textContent).toBe("4");
    expect(rest.querySelector("voice").textContent).toBe("1");
  });
});

describe("renderableScore", () => {
  it("enseña los silencios invisibles con una figura, sin tocar el documento", () => {
    const doc = parse(note(2) + hidden(6));
    const drawn = parseScore(renderableScore(doc));
    expect(hiddenRests(drawn)).toHaveLength(0);
    const rest = drawn.querySelector("rest").parentNode;
    expect(rest.querySelector("type").textContent).toBe("quarter");
    expect(rest.querySelectorAll("dot")).toHaveLength(1);
    expect(hiddenRests(doc)).toHaveLength(1);
    expect(serializeScore(doc)).toContain('print-object="no"');
  });
});

describe("trimPadding", () => {
  it("con `all` quita todo el relleno y el compás pasa a avisar de que falta duración", () => {
    // En el compás del medio: el primero y el último sí pueden ser más cortos.
    const doc = parse(
      `${note(8)}</measure><measure number="2">${note(4)}${hidden(4)}</measure><measure number="3">${note(8)}`
    );
    expect(trimPadding(doc.querySelector('measure[number="2"]'), { all: true })).toBe(true);
    expect(hiddenRests(doc)).toHaveLength(0);
    expect(measureLengthChecks(doc).get("2").reason).toContain("falta 1");
  });

  it("sin `all` solo recorta lo que se pasa del compás", () => {
    const doc = parse(note(4) + hidden(6));
    expect(trimPadding(measureOf(doc))).toBe(true);
    expect(hiddenRests(doc)[0].querySelector("duration").textContent).toBe("4");
  });

  it("ajusta el <backup> para que la otra voz siga empezando en su sitio", () => {
    const doc = parse(note(4) + hidden(4) + backup(8) + note(8, 2));
    trimPadding(measureOf(doc), { all: true });
    expect(text(doc, "backup > duration")).toBe("4");
  });

  it("no cambia nada si no hay relleno", () => {
    expect(trimPadding(measureOf(parse(note(8))), { all: true })).toBe(false);
  });
});
