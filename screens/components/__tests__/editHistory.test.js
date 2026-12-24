import { EditHistory, editElement, toggleInSet } from "../editHistory";
import {
  findNote,
  firstTime,
  parseScore,
  serializeScore,
  setTime,
  transposeNote,
} from "../scoreModel";

const SCORE = `<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Melodía</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions><time print-object="no"><beats>2</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
      <note><rest/><duration>1</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`;

const transposeCommand = (doc, id, delta) =>
  editElement(findNote(doc, id), (el) => transposeNote(el, delta), "altura");

const stepOf = (doc, id) => findNote(doc, id).querySelector("step").textContent;
const alterOf = (doc, id) => findNote(doc, id).querySelector("alter")?.textContent ?? null;

describe("EditHistory con comandos editElement", () => {
  let doc;
  let history;
  beforeEach(() => {
    doc = parseScore(SCORE);
    history = new EditHistory();
  });

  it("deshace y rehace una edición dejando el documento exacto", () => {
    const original = serializeScore(doc);
    history.execute(transposeCommand(doc, "en0", 1));
    const edited = serializeScore(doc);
    expect(alterOf(doc, "en0")).toBe("1");

    history.undo();
    expect(serializeScore(doc)).toBe(original);
    expect(alterOf(doc, "en0")).toBeNull();

    history.redo();
    expect(serializeScore(doc)).toBe(edited);
  });

  it("deshace varias ediciones en orden inverso", () => {
    history.execute(transposeCommand(doc, "en0", 2)); // D
    history.execute(transposeCommand(doc, "en0", 2)); // E
    history.execute(transposeCommand(doc, "en0", 1)); // F
    expect(stepOf(doc, "en0")).toBe("F");
    history.undo();
    expect(stepOf(doc, "en0")).toBe("E");
    history.undo();
    expect(stepOf(doc, "en0")).toBe("D");
    history.redo();
    expect(stepOf(doc, "en0")).toBe("E");
  });

  it("conserva el nodo y su id: la selección sigue valiendo tras deshacer", () => {
    const noteEl = findNote(doc, "en0");
    history.execute(transposeCommand(doc, "en0", 1));
    history.undo();
    expect(findNote(doc, "en0")).toBe(noteEl);
  });

  it("no apunta las ediciones que no cambian nada (subir un silencio)", () => {
    expect(history.execute(transposeCommand(doc, "en1", 1))).toBe(false);
    expect(history.canUndo).toBe(false);
  });

  it("una edición nueva descarta lo deshecho", () => {
    history.execute(transposeCommand(doc, "en0", 1));
    history.undo();
    expect(history.canRedo).toBe(true);
    history.execute(transposeCommand(doc, "en0", 2));
    expect(history.canRedo).toBe(false);
    expect(history.redo()).toBeNull();
  });

  it("deshace también el cambio de compás", () => {
    history.execute(editElement(firstTime(doc), (el) => setTime(el, "3/4"), "compás"));
    expect(firstTime(doc).getAttribute("print-object")).toBeNull();
    history.undo();
    expect(firstTime(doc).getAttribute("print-object")).toBe("no");
    expect(firstTime(doc).querySelector("beats").textContent).toBe("2");
  });

  it("sin nada que deshacer o rehacer devuelve null", () => {
    expect(history.undo()).toBeNull();
    expect(history.redo()).toBeNull();
  });
});

describe("EditHistory: cambios sin guardar", () => {
  const command = () => {
    let value = 0;
    return { execute: () => ++value > 0, undo: () => value-- };
  };

  it("deshacer hasta lo guardado vuelve a no tener cambios", () => {
    const history = new EditHistory();
    expect(history.isDirty).toBe(false);
    history.execute(command());
    expect(history.isDirty).toBe(true);
    history.markSaved();
    expect(history.isDirty).toBe(false);
    history.execute(command());
    expect(history.isDirty).toBe(true);
    history.undo();
    expect(history.isDirty).toBe(false);
    history.undo();
    expect(history.isDirty).toBe(true);
    history.redo();
    expect(history.isDirty).toBe(false);
  });

  it("tras deshacer y editar otra cosa, lo guardado ya no se alcanza", () => {
    const history = new EditHistory();
    history.execute(command());
    history.markSaved();
    history.undo();
    history.execute(command());
    expect(history.isDirty).toBe(true);
  });

  it("respeta el límite de pasos y no da por guardado un estado perdido", () => {
    const history = new EditHistory({ limit: 3 });
    for (let i = 0; i < 5; i++) history.execute(command());
    expect(history.done).toHaveLength(3);
    while (history.undo());
    expect(history.isDirty).toBe(true);
  });

  it("clear deja el historial vacío y sin cambios", () => {
    const history = new EditHistory();
    history.execute(command());
    history.clear();
    expect(history.canUndo).toBe(false);
    expect(history.isDirty).toBe(false);
  });
});

describe("toggleInSet (avisos descartados)", () => {
  const setup = () => {
    let dismissed = new Set(["1:length"]);
    const history = new EditHistory();
    const command = (key, on) =>
      toggleInSet(
        () => dismissed,
        (next) => (dismissed = next),
        key,
        on,
        on ? "ignorar aviso" : "restaurar aviso"
      );
    return { history, command, get: () => dismissed };
  };

  it("descartar y restaurar se deshacen y cuentan como cambios sin guardar", () => {
    const { history, command, get } = setup();
    expect(history.execute(command("2:bar", true))).toBe(true);
    expect([...get()].sort()).toEqual(["1:length", "2:bar"]);
    expect(history.isDirty).toBe(true);
    history.undo();
    expect([...get()]).toEqual(["1:length"]);
    expect(history.isDirty).toBe(false);
    history.redo();
    expect(get().has("2:bar")).toBe(true);
    expect(history.execute(command("1:length", false))).toBe(true);
    expect(get().has("1:length")).toBe(false);
  });

  it("no apunta nada si el aviso ya estaba así", () => {
    const { history, command } = setup();
    expect(history.execute(command("1:length", true))).toBe(false);
    expect(history.execute(command("3:symbols", false))).toBe(false);
    expect(history.canUndo).toBe(false);
  });
});
