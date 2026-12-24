import {
  addPages,
  buildSelection,
  MAX_PAGES,
  pagesOf,
  removePage,
  sortByName,
} from "../pageSelection";

const image = (name) => ({ uri: `file:///${name}`, name, isPdf: false });
const pdf = (name) => ({ uri: null, name, isPdf: true });

describe("buildSelection", () => {
  it("sin archivos no selecciona nada", () => {
    expect(buildSelection([])).toEqual({ selected: null });
    expect(buildSelection(undefined)).toEqual({ selected: null });
  });

  it("un archivo se sube tal cual", () => {
    expect(buildSelection([pdf("a.pdf")]).selected).toEqual({ ...pdf("a.pdf"), pages: null });
    expect(buildSelection([image("a.jpg")]).selected.pages).toBeNull();
  });

  it("varias imágenes son páginas de una partitura, en orden", () => {
    const files = [image("1.jpg"), image("2.jpg"), image("3.jpg")];
    const { selected } = buildSelection(files);
    expect(selected.uri).toBe("file:///1.jpg");
    expect(selected.pages).toEqual(files);
  });

  it("no mezcla un PDF con imágenes", () => {
    expect(buildSelection([image("1.jpg"), pdf("b.pdf")]).error).toMatch(/PDF o varias imágenes/);
  });

  it("respeta el máximo de páginas", () => {
    const files = Array.from({ length: MAX_PAGES + 1 }, (_, i) => image(`${i}.jpg`));
    expect(buildSelection(files).error).toMatch(/como máximo/);
    expect(buildSelection(files.slice(0, MAX_PAGES)).selected.pages).toHaveLength(MAX_PAGES);
  });
});

describe("sortByName", () => {
  it("ordena los números como una persona", () => {
    const names = sortByName([image("pag10.jpg"), image("pag2.jpg"), image("Pag1.jpg")]).map(
      (file) => file.name
    );
    expect(names).toEqual(["Pag1.jpg", "pag2.jpg", "pag10.jpg"]);
  });
});

describe("addPages y removePage", () => {
  it("una foto más convierte la imagen en dos páginas", () => {
    const first = buildSelection([image("1.jpg")]).selected;
    const { selected } = addPages(first, [image("2.jpg")]);
    expect(selected.pages.map((page) => page.name)).toEqual(["1.jpg", "2.jpg"]);
    expect(selected.pages[0].pages).toBeUndefined();
  });

  it("se añaden detrás de las que ya había", () => {
    const two = buildSelection([image("1.jpg"), image("2.jpg")]).selected;
    expect(addPages(two, [image("3.jpg")]).selected.pages).toHaveLength(3);
    expect(pagesOf(two)).toHaveLength(2);
  });

  it("no se puede pasar del máximo ni añadir a un PDF", () => {
    const full = buildSelection(Array.from({ length: MAX_PAGES }, (_, i) => image(`${i}.jpg`)));
    expect(addPages(full.selected, [image("x.jpg")]).error).toMatch(/como máximo/);
    expect(addPages(buildSelection([pdf("a.pdf")]).selected, [image("x.jpg")]).error).toBeTruthy();
  });

  it("quitar páginas vuelve a una imagen sola y después a nada", () => {
    const two = buildSelection([image("1.jpg"), image("2.jpg")]).selected;
    const one = removePage(two, 0).selected;
    expect(one).toEqual({ ...image("2.jpg"), pages: null });
    expect(removePage(one, 0)).toEqual({ selected: null });
  });
});
