import { EXPORT_FORMATS, exportFileName, exportFormat, exportPath } from "../exportFormats";

describe("formatos de exportación", () => {
  test("ofrece PDF, MIDI y MusicXML, en ese orden", () => {
    expect(EXPORT_FORMATS.map((item) => item.format)).toEqual(["pdf", "midi", "musicxml"]);
  });

  test("cada formato tiene extensión, tipo MIME y texto", () => {
    for (const item of EXPORT_FORMATS) {
      expect(item.extension).toMatch(/^\.\w+$/);
      expect(item.mimeType).toContain("/");
      expect(item.label).toBeTruthy();
      expect(item.description).toBeTruthy();
    }
  });

  test("exportFormat lanza con un formato desconocido", () => {
    expect(exportFormat("midi").extension).toBe(".mid");
    expect(() => exportFormat("mp3")).toThrow();
  });

  test("la ruta escapa la clave de la partitura", () => {
    expect(exportPath("abc/1 2", "pdf")).toBe("/sheets/abc%2F1%202/export/pdf");
  });
});

describe("exportFileName", () => {
  test("cambia la extensión del archivo subido por la del formato", () => {
    expect(exportFileName("Sonata.jpg", "pdf")).toBe("Sonata.pdf");
    expect(exportFileName("coral bach.PDF", "midi")).toBe("coral bach.mid");
    expect(exportFileName("Vals", "musicxml")).toBe("Vals.musicxml");
  });

  test("no corta nombres con puntos que no son extensión", () => {
    expect(exportFileName("Op. 27 n.º 2 - Claro de luna", "pdf")).toBe(
      "Op. 27 n.º 2 - Claro de luna.pdf"
    );
    expect(exportFileName("Sonata n.º 2", "pdf")).toBe("Sonata n.º 2.pdf");
  });

  test("quita caracteres que no admiten los sistemas de archivos", () => {
    expect(exportFileName('Dúo: "violín/viola"?.png', "pdf")).toBe("Dúo_ _violín_viola_.pdf");
  });

  test("usa «partitura» si no hay nombre", () => {
    expect(exportFileName("", "pdf")).toBe("partitura.pdf");
    expect(exportFileName(undefined, "midi")).toBe("partitura.mid");
    expect(exportFileName(".jpg", "pdf")).toBe("partitura.pdf");
  });
});
