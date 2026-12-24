/**
 * Atajos de teclado: los de MuseScore 4 por defecto.
 */
import { EDITOR_SHORTCUTS, keyAction, neighbourDuration } from "../editorKeys";

const press = (key, mods = {}) => keyAction({ key, code: "", ...mods });

describe("keyAction (atajos de MuseScore)", () => {
  it.each([
    ["n", {}, ["toggleInput"]],
    ["Escape", {}, ["escape"]],
    ["i", { ctrlKey: true }, ["toggleInsert"]],
    ["c", {}, ["note", "C"]],
    ["G", { shiftKey: true }, ["addToChord", "G"]],
    ["0", {}, ["rest"]],
    ["1", {}, ["duration", "64th"]],
    ["5", {}, ["duration", "quarter"]],
    ["7", {}, ["duration", "whole"]],
    [".", {}, ["dot"]],
    ["-", {}, ["accidental", -1]],
    ["=", {}, ["accidental", 0]],
    ["+", {}, ["accidental", 1]],
    ["t", {}, ["tie"]],
    ["j", {}, ["respell"]],
    ["W", { shiftKey: true }, ["longer"]],
    ["Q", { shiftKey: true }, ["shorter"]],
    ["ArrowUp", {}, ["pitch", 1]],
    ["ArrowDown", { ctrlKey: true }, ["octave", -1]],
    ["ArrowUp", { altKey: true, shiftKey: true }, ["diatonic", 1]],
    ["ArrowDown", { altKey: true }, ["chordNote", -1]],
    ["ArrowRight", {}, ["move", 1]],
    ["ArrowLeft", { ctrlKey: true }, ["measure", -1]],
    ["Delete", {}, ["delete"]],
    ["Delete", { ctrlKey: true }, ["deleteWithTime"]],
    ["z", { ctrlKey: true }, ["undo"]],
    ["Z", { ctrlKey: true, shiftKey: true }, ["redo"]],
    ["y", { ctrlKey: true }, ["redo"]],
  ])("%s %j → %j", (key, mods, expected) => {
    expect(press(key, mods)).toEqual(expected);
  });

  it("Alt+2–9 añade un intervalo (se lee el código de tecla, no el carácter)", () => {
    expect(keyAction({ key: "™", code: "Digit3", altKey: true })).toEqual(["interval", 3]);
    expect(keyAction({ key: "¡", code: "Digit1", altKey: true })).toBeNull();
  });

  it("guardar, zoom y avisos", () => {
    expect(press("s", { ctrlKey: true })).toEqual(["save"]);
    expect(press("+", { ctrlKey: true })).toEqual(["zoom", 1]);
    // En el teclado español, «=» es Mayús+0: tiene que acercar, no volver al 100 %.
    expect(keyAction({ key: "=", code: "Digit0", ctrlKey: true, shiftKey: true })).toEqual([
      "zoom",
      1,
    ]);
    expect(press("-", { ctrlKey: true })).toEqual(["zoom", -1]);
    expect(keyAction({ key: "0", code: "Digit0", ctrlKey: true })).toEqual(["zoom", 0]);
    expect(press("F8")).toEqual(["issue", 1]);
    expect(press("F8", { shiftKey: true })).toEqual(["issue", -1]);
    // Sin Ctrl, - y = siguen siendo alteraciones.
    expect(press("-")).toEqual(["accidental", -1]);
  });

  it("marcas con los atajos de MuseScore", () => {
    expect(press("s")).toEqual(["slur"]);
    expect(press("S", { shiftKey: true })).toEqual(["articulation", "staccato"]);
    expect(press("V", { shiftKey: true })).toEqual(["articulation", "accent"]);
    // Mayús+N es tenuto; N sola sigue siendo el modo escritura.
    expect(press("N", { shiftKey: true })).toEqual(["articulation", "tenuto"]);
    expect(press("n")).toEqual(["toggleInput"]);
    expect(press("<")).toEqual(["hairpin", "crescendo"]);
    expect(press(">", { shiftKey: true })).toEqual(["hairpin", "diminuendo"]);
    expect(press("F9")).toEqual(["palettes"]);
    expect(press("Insert")).toEqual(["insertMeasure"]);
  });

  it("grupos irregulares, portapapeles y adornos", () => {
    expect(keyAction({ key: "3", code: "Digit3", ctrlKey: true })).toEqual(["tuplet", 3]);
    // Con Mayús (teclado español) la tecla da otro carácter: cuenta el código.
    expect(keyAction({ key: "·", code: "Digit3", ctrlKey: true, shiftKey: true })).toEqual([
      "tuplet",
      3,
    ]);
    expect(keyAction({ key: "7", code: "Numpad7", ctrlKey: true })).toEqual(["tuplet", 7]);
    expect(keyAction({ key: "1", code: "Digit1", ctrlKey: true })).toBeNull();
    expect(press("c", { ctrlKey: true })).toEqual(["copy"]);
    expect(press("v", { metaKey: true })).toEqual(["paste"]);
    expect(press("r")).toEqual(["repeat"]);
    expect(press("/")).toEqual(["grace"]);
    // Alt+3 sigue siendo el intervalo de tercera.
    expect(keyAction({ key: "#", code: "Digit3", altKey: true })).toEqual(["interval", 3]);
  });

  it("deja al navegador los demás atajos con Ctrl y las teclas que no son del editor", () => {
    expect(press("x", { ctrlKey: true })).toBeNull();
    expect(press("r", { metaKey: true })).toBeNull();
    expect(press("x")).toBeNull();
    expect(press("Tab")).toBeNull();
  });
});

describe("neighbourDuration", () => {
  it("dobla y parte la figura", () => {
    expect(neighbourDuration("quarter", 1)).toBe("half");
    expect(neighbourDuration("quarter", -1)).toBe("eighth");
    expect(neighbourDuration("whole", 1)).toBeNull();
  });
});

describe("EDITOR_SHORTCUTS (ayuda de la pantalla de Cuenta)", () => {
  it.each(EDITOR_SHORTCUTS.map((shortcut) => [shortcut.label, shortcut]))(
    "%s hace lo que dice",
    (_label, { example, action }) => {
      expect(keyAction({ code: "", ...example })?.[0]).toBe(action);
    }
  );
});
