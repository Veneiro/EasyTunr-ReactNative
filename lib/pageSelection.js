/**
 * Reglas para subir varias páginas de una vez (galería, web o escáner).
 *
 * El backend convierte en una sola partitura un PDF o varias imágenes (como
 * máximo 20), pero no un PDF junto con imágenes.
 */

/** Páginas que el backend convierte como máximo en una subida. */
export const MAX_PAGES = 20;

const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** Ordena por nombre como lo haría una persona (`foto2` antes que `foto10`). */
export function sortByName(files) {
  return [...files].sort((a, b) => byName.compare(a.name, b.name));
}

/**
 * Convierte los archivos elegidos (`{ uri, name, isPdf, file? }`, en orden) en
 * la selección que se sube: el archivo tal cual si es uno, o la primera página
 * con `pages` (todas) si son varias imágenes.
 *
 * Devuelve `{ selected }`, `{ error }` o `{ selected: null }` si no hay archivos.
 */
export function buildSelection(files) {
  if (!files?.length) {
    return { selected: null };
  }
  if (files.length === 1) {
    return { selected: { ...withoutPages(files[0]), pages: null } };
  }
  if (files.some((file) => file.isPdf)) {
    return { error: "Elige un PDF o varias imágenes, pero no las dos cosas a la vez." };
  }
  if (files.length > MAX_PAGES) {
    return {
      error: `Has elegido ${files.length} imágenes; como máximo se convierten ${MAX_PAGES} a la vez.`,
    };
  }
  const pages = files.map(withoutPages);
  return { selected: { ...pages[0], isPdf: false, pages } };
}

/** Páginas de una selección, en orden. */
export function pagesOf(selected) {
  if (!selected) {
    return [];
  }
  return selected.pages || [withoutPages(selected)];
}

/** Añade `files` detrás de las páginas ya elegidas (p. ej. otra foto con la cámara). */
export function addPages(selected, files) {
  return buildSelection([...pagesOf(selected), ...files]);
}

/** Quita la página `index`; con una sola página queda una imagen normal y sin ninguna, nada. */
export function removePage(selected, index) {
  return buildSelection(pagesOf(selected).filter((_, position) => position !== index));
}

function withoutPages({ pages: _pages, ...file }) {
  return file;
}
