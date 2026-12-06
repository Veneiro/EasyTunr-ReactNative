/**
 * Deshacer/rehacer del editor (patrón Command).
 *
 * Cada edición es un comando con `execute()` y `undo()`. `EditHistory` guarda los
 * hechos y los deshechos, y recuerda cuál era el último al guardar para saber si
 * hay cambios sin guardar (deshacer hasta ese punto vuelve a "guardado").
 */

/** Marca de guardado a la que ya no se puede volver deshaciendo (se salió del límite). */
const UNREACHABLE = Symbol("unreachable");

/** Deja `target` igual que `snapshot` (atributos e hijos) sin sustituir el nodo. */
function restoreElement(target, snapshot) {
  for (const { name } of [...target.attributes]) target.removeAttribute(name);
  for (const { name, value } of [...snapshot.attributes]) target.setAttribute(name, value);
  target.replaceChildren(...[...snapshot.childNodes].map((node) => node.cloneNode(true)));
}

/**
 * Comando que modifica un elemento del MusicXML con `mutate(element)`.
 *
 * Guarda una copia del elemento antes y después del cambio y, al deshacer o
 * rehacer, restaura esa copia en el mismo nodo (así siguen valiendo las
 * referencias y los ids). Si `mutate` devuelve false, no hubo cambio y el
 * comando no se apunta en el historial.
 */
export function editElement(element, mutate, label) {
  let before = null;
  let after = null;
  return {
    label,
    execute() {
      if (after) {
        restoreElement(element, after); // rehacer
        return true;
      }
      before = element.cloneNode(true);
      if (mutate(element) === false) return false;
      after = element.cloneNode(true);
      return true;
    },
    undo() {
      restoreElement(element, before);
    },
  };
}

export class EditHistory {
  /** `limit`: número máximo de pasos que se pueden deshacer. */
  constructor({ limit = 200 } = {}) {
    this.limit = limit;
    this.clear();
  }

  /** Vacía el historial (al abrir otra partitura); el estado actual cuenta como guardado. */
  clear() {
    this.done = [];
    this.undone = [];
    // Último comando aplicado cuando se guardó (null: ninguno, el documento recién abierto).
    this.savedMarker = null;
  }

  /** Ejecuta `command` y lo apunta. Devuelve false si no cambió nada. */
  execute(command) {
    if (command.execute() === false) return false;
    this.done.push(command);
    if (this.done.length > this.limit) {
      const dropped = this.done.shift();
      // Si se guardó antes de ese paso, ya no se puede volver a lo guardado.
      if (this.savedMarker === null || this.savedMarker === dropped) this.savedMarker = UNREACHABLE;
    }
    this.undone = [];
    return true;
  }

  /** Deshace el último comando y lo devuelve (o null si no hay). */
  undo() {
    const command = this.done.pop();
    if (!command) return null;
    command.undo();
    this.undone.push(command);
    return command;
  }

  /** Rehace el último comando deshecho y lo devuelve (o null si no hay). */
  redo() {
    const command = this.undone.pop();
    if (!command) return null;
    command.execute();
    this.done.push(command);
    return command;
  }

  get canUndo() {
    return this.done.length > 0;
  }

  get canRedo() {
    return this.undone.length > 0;
  }

  /** Apunta el estado actual como guardado. */
  markSaved() {
    this.savedMarker = this.done.at(-1) ?? null;
  }

  /** Hay cambios respecto a lo último guardado. */
  get isDirty() {
    return (this.done.at(-1) ?? null) !== this.savedMarker;
  }
}
