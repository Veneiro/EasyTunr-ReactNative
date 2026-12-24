import {
  countSheets,
  filterSheets,
  pageCount,
  recentSheets,
  relativeDate,
  sheetMeta,
  sheetName,
  sheetStatus,
  thumbnailPath,
} from "../sheetInfo";

const NOW = new Date(2026, 11, 7, 18, 0).getTime(); // 7 dic 2026, 18:00 (hora local)
const minutesAgo = (minutes) => NOW - minutes * 60000;

describe("relativeDate", () => {
  test("minutos y horas", () => {
    expect(relativeDate(NOW - 20 * 1000, NOW)).toBe("ahora");
    expect(relativeDate(minutesAgo(5), NOW)).toBe("hace 5 min");
    expect(relativeDate(minutesAgo(3 * 60 + 10), NOW)).toBe("hace 3 h");
  });

  test("ayer y días, por días de calendario", () => {
    expect(relativeDate(new Date(2026, 11, 6, 9, 0).getTime(), NOW)).toBe("ayer");
    expect(relativeDate(new Date(2026, 11, 3, 23, 0).getTime(), NOW)).toBe("hace 4 días");
  });

  test("a partir de una semana, la fecha; con año si es otro", () => {
    expect(relativeDate(new Date(2026, 10, 28).getTime(), NOW)).toBe("28 nov");
    expect(relativeDate(new Date(2025, 0, 5).getTime(), NOW)).toBe("5 ene 2025");
  });

  test("acepta la fecha HTTP que devuelve Flask y descarta las no válidas", () => {
    expect(relativeDate(new Date(minutesAgo(10)).toUTCString(), NOW)).toBe("hace 10 min");
    expect(relativeDate(undefined, NOW)).toBe("");
    expect(relativeDate("no es una fecha", NOW)).toBe("");
  });
});

describe("estado y detalles de una partitura", () => {
  const omr = { name: "Coral", type: "omr", musicxml: "a.musicxml", filename: "a.png" };

  test("sin abrir: sin revisar; abierta con avisos: en corrección; sin avisos: corregida", () => {
    const opened = (warnings) => ({ opened_at: "2026-12-07T18:00:00+00:00", warnings });
    expect(sheetStatus(omr).key).toBe("pending");
    expect(sheetStatus({ ...omr, review: opened(3) })).toEqual({
      key: "reviewing",
      tone: "progress",
      label: "En corrección · 3 avisos",
    });
    expect(sheetStatus({ ...omr, review: opened(1) }).label).toBe("En corrección · 1 aviso");
    expect(sheetStatus({ ...omr, review: opened(0) }).key).toBe("corrected");
    // Guardar una versión no basta: cuentan los avisos que quedan.
    expect(sheetStatus({ ...omr, versions: [{}], review: opened(2) }).key).toBe("reviewing");
    expect(sheetStatus({ ...omr, versions: [{}], review: opened(0) }).key).toBe("corrected");
    expect(sheetStatus({ name: "x" }).key).toBe("missing");
  });

  test("corregidas antes de existir la revisión: en corrección (no se sabe qué avisos quedan)", () => {
    expect(sheetStatus({ ...omr, versions: [{}] }).key).toBe("reviewing");
  });

  test("páginas y nombre", () => {
    expect(pageCount(omr)).toBe(1);
    expect(pageCount({ ...omr, pages: ["p1.png", "p2.png"] })).toBe(2);
    expect(pageCount({ type: "audio" })).toBe(0);
    expect(sheetName({ filename: "foto.jpg" })).toBe("foto.jpg");
    expect(sheetName({})).toBe("Partitura sin nombre");
  });

  test("línea de detalles", () => {
    const sheet = { ...omr, pages: ["1", "2"], versions: [{}, {}], created_at: minutesAgo(5) };
    expect(sheetMeta(sheet, NOW)).toBe("2 págs. · versión 3 · hace 5 min");
    expect(sheetMeta({ type: "audio", musicxml: "m" }, NOW)).toBe("Audio");
  });

  test("miniatura: primera página, la foto, o nada para audio y PDF sin páginas", () => {
    expect(thumbnailPath({ ...omr, pages: ["b.p1.png"] })).toBe("/uploads/conversions/b.p1.png");
    expect(thumbnailPath(omr)).toBe("/uploads/sheets/a.png");
    expect(thumbnailPath({ ...omr, filename: "a.PDF" })).toBeNull();
    expect(thumbnailPath({ type: "audio", filename: "a.m4a" })).toBeNull();
  });
});

describe("filtrar, contar y ordenar la biblioteca", () => {
  const sheets = [
    { name: "Canción de cuna", musicxml: "1", created_at: minutesAgo(30) },
    {
      name: "Coral BWV 269",
      musicxml: "2",
      versions: [{}],
      review: { opened_at: "2026-12-07T17:00:00+00:00", warnings: 0 },
      created_at: minutesAgo(5),
    },
    { name: "Melodía", type: "audio", musicxml: "3" },
    {
      name: "Vals",
      musicxml: "4",
      review: { opened_at: "2026-12-07T16:00:00+00:00", warnings: 2 },
      created_at: minutesAgo(60),
    },
  ];

  test("busca sin tildes ni mayúsculas, con todas las palabras", () => {
    expect(filterSheets(sheets, { query: "cancion" }).map(sheetName)).toEqual(["Canción de cuna"]);
    expect(filterSheets(sheets, { query: "CORAL 269" })).toHaveLength(1);
    expect(filterSheets(sheets, { query: "coral cuna" })).toHaveLength(0);
  });

  test("filtra por estado y por audio", () => {
    expect(filterSheets(sheets, { filter: "corrected" }).map(sheetName)).toEqual(["Coral BWV 269"]);
    expect(filterSheets(sheets, { filter: "pending" })).toHaveLength(2);
    expect(filterSheets(sheets, { filter: "reviewing" }).map(sheetName)).toEqual(["Vals"]);
    expect(filterSheets(sheets, { filter: "audio" }).map(sheetName)).toEqual(["Melodía"]);
  });

  test("cuenta por estado", () => {
    expect(countSheets(sheets)).toEqual({
      total: 4,
      pending: 2,
      reviewing: 1,
      corrected: 1,
      audio: 1,
    });
  });

  test("recientes primero; las de fecha desconocida, al final", () => {
    expect(recentSheets(sheets, 3).map(sheetName)).toEqual([
      "Coral BWV 269",
      "Canción de cuna",
      "Vals",
    ]);
  });
});
