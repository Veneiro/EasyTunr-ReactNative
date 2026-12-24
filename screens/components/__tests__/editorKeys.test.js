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

  it("deja al navegador los demás atajos con Ctrl y las teclas que no son del editor", () => {
    expect(press("c", { ctrlKey: true })).toBeNull();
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
