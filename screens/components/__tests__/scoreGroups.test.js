/**
 * Agrupaciones de notas: grupos irregulares (scoreTuplets.js), barras de unión
 * (scoreBeams.js), notas de adorno, ornamentos, textos y tempo, y copiar y pegar
 * compases (scoreClipboard.js).
 */
import { EditHistory, editElement } from "../editHistory";
import { breakBeam, beamState, joinBeam, removeBeam, resetBeams } from "../scoreBeams";
import { copyMeasure, pasteMeasure, repeatMeasure } from "../scoreClipboard";
import { addGraceNote, cursorAt, writeAtCursor } from "../scoreInput";
import {
  measureMarks,
  noteMarks,
  removeNoteMark,
  setTempo,
  toggleArpeggio,
  toggleOrnament,
  toggleText,
} from "../scoreMarks";
import {
  deleteNote,
  describeNote,
  findNote,
  measureLengthChecks,
  parseScore,
  scoreMeasures,
  serializeScore,
  setDuration,
} from "../scoreModel";
import {
  groupAsTuplet,
  makeTuplet,
  mergeTuplet,
  tupletMembers,
  tupletRatio,
  ungroupTuplet,
} from "../scoreTuplets";

/** Partitura de una parte con `measures` (contenido de cada compás). */
const score = (measures, { time = "2/4", divisions = 2 } = {}) => {
  const [beats, beatType] = time.split("/");
  return `
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Melodía</part-name></score-part></part-list>
  <part id="P1">${measures
    .map(
      (content, i) =>
        `<measure number="${i + 1}">${
          i === 0
            ? `<attributes><divisions>${divisions}</divisions><key><fifths>0</fifths></key><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`
            : ""
        }${content}</measure>`
    )
    .join("")}
  </part>
</score-partwise>`;
};

const note = (step, duration, type, extra = "") =>
  `<note><pitch><step>${step}</step><octave>5</octave></pitch><duration>${duration}</duration><voice>1</voice><type>${type}</type>${extra}</note>`;
const rest = (duration, type) =>
  `<note><rest/><duration>${duration}</duration><voice>1</voice><type>${type}</type></note>`;

const notesOf = (measure) => [...measure.querySelectorAll(":scope > note")];
const durations = (measure) =>
  notesOf(measure).map((n) => Number(n.querySelector("duration").textContent));
const divisionsOf = (xmlDoc) => Number(xmlDoc.querySelector("divisions").textContent);
const lengthOk = (xmlDoc, number = "1") => measureLengthChecks(xmlDoc).get(number).ok;

describe("makeTuplet (Ctrl+3: convertir en tresillo)", () => {
  it("parte una negra en tres corcheas de tresillo y multiplica las divisiones", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    const [first] = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(makeTuplet(first, 3)).toBe(first.getAttribute("id"));
    const measure = scoreMeasures(xmlDoc)[0];
    // 2 divisiones por negra no se dividen entre 3: pasan a 6.
    expect(divisionsOf(xmlDoc)).toBe(6);
    expect(durations(measure)).toEqual([2, 2, 2, 6]);
    const members = tupletMembers(first);
    expect(members).toHaveLength(3);
    expect(members.map((n) => n.querySelector("type").textContent)).toEqual([
      "eighth",
      "eighth",
      "eighth",
    ]);
    expect(members[0].querySelector("pitch step").textContent).toBe("C");
    expect(members[1].querySelector("rest")).not.toBeNull();
    expect(tupletRatio(members[2])).toEqual({ actual: 3, normal: 2 });
    expect(members[0].querySelector('notations > tuplet[type="start"]')).not.toBeNull();
    expect(members[2].querySelector('notations > tuplet[type="stop"]')).not.toBeNull();
    expect(lengthOk(xmlDoc)).toBe(true);
    expect(describeNote(members[0])).toContain("corchea de tresillo");
  });

  it("quintillo de negra en semicorcheas; dosillo de negra con puntillo", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    makeTuplet(notesOf(scoreMeasures(xmlDoc)[0])[0], 5);
    const types = tupletMembers(notesOf(scoreMeasures(xmlDoc)[0])[0]).map(
      (n) => n.querySelector("type").textContent
    );
    expect(types).toEqual(Array(5).fill("16th"));
    expect(lengthOk(xmlDoc)).toBe(true);

    const compound = parseScore(score([note("C", 3, "quarter", "<dot/>")], { time: "3/8" }));
    makeTuplet(notesOf(scoreMeasures(compound)[0])[0], 2);
    const members = tupletMembers(notesOf(scoreMeasures(compound)[0])[0]);
    expect(members.map((n) => n.querySelector("type").textContent)).toEqual(["eighth", "eighth"]);
    expect(lengthOk(compound)).toBe(true);
  });

  it("acepta una proporción a medida y rechaza lo que no se puede", () => {
    const xmlDoc = parseScore(score([note("C", 3, "quarter", "<dot/>")], { time: "3/8" }));
    const [dotted] = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(makeTuplet(dotted, 5, 3).reason).toBeUndefined();
    expect(tupletRatio(dotted)).toEqual({ actual: 5, normal: 3 });
    expect(tupletMembers(dotted)).toHaveLength(5);
    expect(lengthOk(xmlDoc)).toBe(true);
    expect(makeTuplet(dotted, 3).reason).toMatch(/ya es de un grupo/);
    // Una blanca no se parte en un cuatrillo (4 en el tiempo de 3 figuras iguales).
    const half = parseScore(score([note("C", 4, "half")]));
    expect(makeTuplet(notesOf(scoreMeasures(half)[0])[0], 4).reason).toMatch(/cuatrillo/);
    const other = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    expect(makeTuplet(notesOf(scoreMeasures(other)[0])[0], 1).reason).toBeTruthy();
  });

  it("se deshace y se rehace con el historial", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    const before = serializeScore(xmlDoc);
    const history = new EditHistory();
    const part = xmlDoc.querySelector("part");
    const id = notesOf(scoreMeasures(xmlDoc)[0])[0].getAttribute("id");
    expect(
      history.execute(editElement(part, () => makeTuplet(findNote(xmlDoc, id), 3), "tresillo"))
    ).toBe(true);
    const after = serializeScore(xmlDoc);
    history.undo();
    expect(serializeScore(xmlDoc)).toBe(before);
    history.redo();
    expect(serializeScore(xmlDoc)).toBe(after);
  });
});

describe("groupAsTuplet (el OMR leyó tres corcheas sin tresillo)", () => {
  it("agrupa tres corcheas y el compás deja de pasarse", () => {
    const content = note("C", 1, "eighth") + note("D", 1, "eighth") + note("E", 1, "eighth");
    const xmlDoc = parseScore(score([content + note("F", 2, "quarter")]));
    expect(lengthOk(xmlDoc)).toBe(false);
    const [first] = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(typeof groupAsTuplet(first, 3)).toBe("string");
    expect(lengthOk(xmlDoc)).toBe(true);
    expect(tupletMembers(first)).toHaveLength(3);
    // Las alturas no cambian.
    expect(
      notesOf(scoreMeasures(xmlDoc)[0]).map((n) => n.querySelector("step").textContent)
    ).toEqual(["C", "D", "E", "F"]);
  });

  it("rechaza figuras distintas o notas que faltan", () => {
    const xmlDoc = parseScore(
      score([note("C", 1, "eighth") + note("D", 2, "quarter") + note("E", 1, "eighth")])
    );
    const [first] = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(groupAsTuplet(first, 3).reason).toMatch(/misma figura/);
    expect(groupAsTuplet(first, 5).reason).toMatch(/Hacen falta 5/);
  });
});

describe("quitar un grupo", () => {
  const tripletScore = () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    makeTuplet(notesOf(scoreMeasures(xmlDoc)[0])[0], 3);
    return xmlDoc;
  };

  it("mergeTuplet lo funde en la figura que ocupa, con la altura de la primera", () => {
    const xmlDoc = tripletScore();
    const first = notesOf(scoreMeasures(xmlDoc)[0])[0];
    expect(mergeTuplet(notesOf(scoreMeasures(xmlDoc)[0])[1])).toBe(first.getAttribute("id"));
    const measure = scoreMeasures(xmlDoc)[0];
    expect(notesOf(measure)).toHaveLength(2);
    expect(first.querySelector("type").textContent).toBe("quarter");
    expect(first.querySelector("time-modification")).toBeNull();
    expect(first.querySelector("notations")).toBeNull();
    expect(lengthOk(xmlDoc)).toBe(true);
  });

  it("ungroupTuplet devuelve a las notas su duración normal", () => {
    const content = note("C", 1, "eighth") + note("D", 1, "eighth") + note("E", 1, "eighth");
    const xmlDoc = parseScore(score([content]));
    const [first] = notesOf(scoreMeasures(xmlDoc)[0]);
    groupAsTuplet(first, 3);
    ungroupTuplet(first);
    const measure = scoreMeasures(xmlDoc)[0];
    expect(notesOf(measure).every((n) => !n.querySelector("time-modification, tuplet"))).toBe(true);
    // Vuelven a durar una corchea cada una (con las divisiones que haya).
    const eighth = divisionsOf(xmlDoc) / 2;
    expect(durations(measure)).toEqual([eighth, eighth, eighth]);
  });

  it("aparece en las marcas de la nota y se quita o se separa desde ahí", () => {
    const xmlDoc = tripletScore();
    const first = notesOf(scoreMeasures(xmlDoc)[0])[0];
    const mark = noteMarks(first).find((m) => m.key === "tuplet");
    expect(mark).toEqual({ key: "tuplet", label: "Tresillo", actions: ["ungroup"] });
    expect(typeof removeNoteMark(first, "tuplet", "ungroup")).toBe("string");
    expect(first.querySelector("time-modification")).toBeNull();
  });

  it("los miembros sin marcas de principio y fin se agrupan por la proporción", () => {
    const tm =
      "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>";
    const six = ["C", "D", "E", "F", "G", "A"].map((s) => note(s, 2, "eighth", tm)).join("");
    const xmlDoc = parseScore(score([six], { divisions: 6 }));
    const notes = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(tupletMembers(notes[4])).toEqual(notes.slice(3));
  });
});

describe("escribir y borrar dentro de un tresillo", () => {
  it("la nota escrita sustituye al miembro y el cursor pasa al siguiente", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    const [first] = notesOf(scoreMeasures(xmlDoc)[0]);
    makeTuplet(first, 3);
    const second = tupletMembers(first)[1];
    const result = writeAtCursor(xmlDoc, cursorAt(second), {
      pitch: { step: "E" },
      type: "quarter",
    });
    expect(result.noteId).toBe(second.getAttribute("id"));
    expect(second.querySelector("step").textContent).toBe("E");
    expect(second.querySelector("type").textContent).toBe("eighth");
    expect(tupletMembers(first)).toHaveLength(3);
    expect(result.cursor.onset).toBeCloseTo(2 / 3);
    // Borrar el último miembro conserva el final del corchete.
    const last = tupletMembers(first)[2];
    writeAtCursor(xmlDoc, result.cursor, { pitch: { step: "G" }, type: "quarter" });
    deleteNote(last);
    expect(last.querySelector('notations > tuplet[type="stop"]')).not.toBeNull();
    expect(lengthOk(xmlDoc)).toBe(true);
  });

  it("cambiar la figura de un miembro no se hace", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    const [first] = notesOf(scoreMeasures(xmlDoc)[0]);
    makeTuplet(first, 3);
    expect(setDuration(first, "quarter")).toBe(false);
  });
});

describe("barras de unión (scoreBeams)", () => {
  const four = () =>
    parseScore(
      score([
        ["C", "D", "E", "F"]
          .map((s, i) =>
            note(s, 1, "eighth", `<beam number="1">${["begin", "end", "begin", "end"][i]}</beam>`)
          )
          .join(""),
      ])
    );

  it("une dos grupos, corta uno y deja una nota suelta", () => {
    const xmlDoc = four();
    const notes = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(joinBeam(notes[2])).toBe(true);
    expect(notes.map(beamState)).toEqual(["start", "middle", "middle", "middle"]);
    expect(breakBeam(notes[1])).toBe(true);
    // La primera se queda sola: sin barra.
    expect(notes.map(beamState)).toEqual(["none", "start", "middle", "middle"]);
    expect(removeBeam(notes[3])).toBe(true);
    expect(notes.map(beamState)).toEqual(["none", "start", "middle", "none"]);
    // Una edición en el compás (barra automática) no vuelve a unir las sueltas.
    setDuration(notes[1], "16th");
    expect(beamState(notes[0])).toBe("none");
    // La marca interna no se guarda en el MusicXML.
    expect(serializeScore(xmlDoc)).not.toContain("nobeam");
  });

  it("resetBeams vuelve a la agrupación por partes", () => {
    const xmlDoc = four();
    const notes = notesOf(scoreMeasures(xmlDoc)[0]);
    removeBeam(notes[0]);
    expect(resetBeams(notes[0])).toBe(true);
    expect(notes.map(beamState)).toEqual(["start", "middle", "start", "middle"]);
  });

  it("no hace nada con negras", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    const notes = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(beamState(notes[0])).toBeNull();
    expect(joinBeam(notes[1])).toBe(false);
  });
});

describe("notas de adorno", () => {
  it("añade una acciaccatura delante de la nota y Supr la quita sin dejar silencio", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    const target = notesOf(scoreMeasures(xmlDoc)[0])[1];
    const id = addGraceNote(target);
    const grace = findNote(xmlDoc, id);
    expect(grace.nextElementSibling).toBe(target);
    expect(grace.querySelector("grace").getAttribute("slash")).toBe("yes");
    expect(grace.querySelector("duration")).toBeNull();
    expect(describeNote(grace)).toContain("nota de adorno");
    expect(lengthOk(xmlDoc)).toBe(true);
    expect(deleteNote(grace)).toBe(target.getAttribute("id"));
    expect(notesOf(scoreMeasures(xmlDoc)[0])).toHaveLength(2);
  });

  it("no se pone en un silencio", () => {
    const xmlDoc = parseScore(score([rest(4, "half")]));
    expect(addGraceNote(notesOf(scoreMeasures(xmlDoc)[0])[0])).toBe(false);
  });
});

describe("ornamentos, arpegio, textos y tempo", () => {
  it("pone y quita ornamentos y los lista", () => {
    const xmlDoc = parseScore(score([note("C", 4, "half")]));
    const [n] = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(toggleOrnament(n, "trill-mark")).toBe(true);
    expect(toggleOrnament(n, "tremolo")).toBe(true);
    expect(n.querySelector("ornaments > tremolo").textContent).toBe("3");
    expect(noteMarks(n).map((m) => m.label)).toEqual(["Trino", "Trémolo"]);
    removeNoteMark(n, "ornament:trill-mark");
    removeNoteMark(n, "ornament:tremolo");
    expect(n.querySelector("notations")).toBeNull();
  });

  it("el arpegio va en todas las notas del acorde", () => {
    const chord = `<note><chord/><pitch><step>E</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>half</type></note>`;
    const xmlDoc = parseScore(score([note("C", 4, "half") + chord]));
    const [n] = notesOf(scoreMeasures(xmlDoc)[0]);
    expect(toggleArpeggio(n)).toBe(true);
    expect(xmlDoc.querySelectorAll("arpeggiate")).toHaveLength(2);
    expect(toggleArpeggio(n)).toBe(true);
    expect(xmlDoc.querySelectorAll("arpeggiate")).toHaveLength(0);
    const single = parseScore(score([note("C", 4, "half")]));
    expect(toggleArpeggio(notesOf(scoreMeasures(single)[0])[0])).toBe(false);
  });

  it("texto en la nota o en el compás; repetirlo lo quita", () => {
    const xmlDoc = parseScore(score([note("C", 2, "quarter") + note("D", 2, "quarter")]));
    const measure = scoreMeasures(xmlDoc)[0];
    const second = notesOf(measure)[1];
    expect(toggleText(second, "dolce", { below: true })).toBe(true);
    const direction = second.previousElementSibling;
    expect(direction.getAttribute("placement")).toBe("below");
    expect(direction.querySelector("words").getAttribute("font-style")).toBe("italic");
    expect(toggleText(measure, "rit.")).toBe(true);
    expect(measureMarks(measure).map((m) => m.label)).toEqual(["Texto «rit.»", "Texto «dolce»"]);
    expect(toggleText(second, "dolce")).toBe(true);
    expect(measure.querySelectorAll("direction")).toHaveLength(1);
    expect(toggleText(measure, "   ")).toBe(false);
  });

  it("el tempo se sustituye en el mismo sitio y lleva su <sound>", () => {
    const xmlDoc = parseScore(score([note("C", 4, "half")]));
    const measure = scoreMeasures(xmlDoc)[0];
    expect(setTempo(measure, 120, "quarter", "Allegro")).toBe(true);
    expect(setTempo(measure, 60, "quarter.")).toBe(true);
    expect(measure.querySelectorAll("direction")).toHaveLength(1);
    expect(measure.querySelector("sound").getAttribute("tempo")).toBe("90");
    expect(measure.querySelector("beat-unit-dot")).not.toBeNull();
    expect(measureMarks(measure)[0].label).toBe("Tempo (negra con puntillo = 60)");
    expect(setTempo(measure, 0)).toBe(false);
  });
});

describe("copiar y pegar compases", () => {
  it("pega el contenido con ids nuevos y pasa las duraciones a las divisiones de destino", () => {
    const xmlDoc = parseScore(
      score([note("C", 2, "quarter") + note("D", 2, "quarter"), rest(4, "half")])
    );
    const [first, second] = scoreMeasures(xmlDoc);
    const clip = copyMeasure(first);
    // Las divisiones de la parte cambian (un tresillo en otro compás) antes de pegar.
    makeTuplet(notesOf(first)[0], 3);
    expect(pasteMeasure(second, clip)).toBe(true);
    expect(durations(second)).toEqual([6, 6]);
    expect(notesOf(second).map((n) => n.querySelector("step").textContent)).toEqual(["C", "D"]);
    const ids = [...xmlDoc.querySelectorAll("note")].map((n) => n.getAttribute("id"));
    expect(new Set(ids).size).toBe(ids.length);
    expect(lengthOk(xmlDoc, "2")).toBe(true);
    expect(pasteMeasure(second, null)).toBe(false);
  });

  it("R repite el compás en el siguiente", () => {
    const xmlDoc = parseScore(score([note("E", 4, "half"), rest(4, "half")]));
    const [first] = scoreMeasures(xmlDoc);
    expect(repeatMeasure(first)).toBe("2");
    expect(scoreMeasures(xmlDoc)[1].querySelector("step").textContent).toBe("E");
    expect(repeatMeasure(scoreMeasures(xmlDoc)[1])).toBe(false);
  });
});
