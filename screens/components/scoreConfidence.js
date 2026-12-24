/**
 * Compases dudosos: por la confianza que da el motor OMR y porque su duración
 * no cuadra con la indicación de compás.
 *
 * `confidence` es el `confidence.json` de copisteria (lo devuelve
 * `GET /sheets/<key>/score`): por cada compás, la probabilidad de que su barra sea
 * real (`bar`) y los símbolos que contiene con su confianza (`symbols[].p`).
 */

/** Por debajo, la barra probablemente sobra: el compás es parte del anterior o del siguiente. */
export const BAR_DOUBT = 0.5;
/** Por debajo, el símbolo puede estar mal leído. */
export const SYMBOL_DOUBT = 0.8;

const SYMBOL_NAMES = [
  ["note", "nota"],
  ["rest", "silencio"],
  ["mRest", "silencio"],
  ["barLine", "barra de compás"],
  ["clef", "clave"],
  ["keySig", "armadura"],
  ["timeSig", "indicación de compás"],
  ["accidental", "alteración"],
  ["dots", "puntillo"],
  ["beam", "barra de unión"],
  ["flag", "corchete"],
  ["tie", "ligadura"],
  ["curve", "ligadura"],
  ["ending", "casilla de repetición"],
  ["repeat", "signo de repetición"],
];

const percent = (p) => `${Math.round(p * 100)} %`;

/** Nombre legible de una clase de copisteria (p. ej. `note_16th` → "nota"). */
export function symbolName(cls) {
  return SYMBOL_NAMES.find(([prefix]) => cls.startsWith(prefix))?.[1] || cls;
}

/**
 * Dudas del motor por número de compás: `Map<número, { bar, symbols }>`, con el
 * texto de cada aviso (o null): `bar` si la barra probablemente sobra y
 * `symbols` si algún símbolo es dudoso. Mapa vacío si no hay confianza o no
 * cuadra con el MusicXML.
 */
export function measureDoubts(confidence) {
  const doubts = new Map();
  if (!confidence?.aligned || !Array.isArray(confidence.measures)) return doubts;

  for (const measure of confidence.measures) {
    const bar =
      typeof measure.bar === "number" && measure.bar < BAR_DOUBT
        ? `Barra dudosa (${percent(measure.bar)}): puede que este compás forme parte del anterior o del siguiente.`
        : null;
    const symbols = (measure.symbols || [])
      .filter((symbol) => symbol.p < SYMBOL_DOUBT)
      .sort((a, b) => a.p - b.p);
    const symbolText = symbols.length
      ? `Símbolos dudosos: ${symbols.map((s) => `${symbolName(s.cls)} (${percent(s.p)})`).join(", ")}.`
      : null;
    if (bar || symbolText) doubts.set(String(measure.number), { bar, symbols: symbolText });
  }
  return doubts;
}

/** Gravedad de cada tipo de aviso, de más a menos grave. */
export const ISSUE_KINDS = ["length", "bar", "symbols"];

/** Nombre corto de cada tipo de aviso (lista de avisos del editor). */
export const ISSUE_LABELS = {
  length: "Duración",
  bar: "Barra dudosa",
  symbols: "Símbolos dudosos",
};

/** Identificador estable de un aviso: "<compás>:<tipo>" (p. ej. "12:length"). */
export const issueKey = (number, kind) => `${number}:${kind}`;

/**
 * Lista de avisos de la partitura, en el orden de `numbers` y, dentro de cada
 * compás, del más grave al menos grave: `[{ key, number, kind, text, dismissed }]`.
 *
 * Une las dudas del motor (`measureDoubts`) con la comprobación de duración
 * (`measureLengthChecks`). En los compases de `edited` (los que el usuario ya ha
 * corregido) no se avisa de las dudas del motor: se referían a lo que leyó el
 * OMR, que ya no está. La comprobación de duración se sigue haciendo porque mira
 * lo que hay ahora. Si un compás ya dura lo que pide la indicación de compás, su
 * barra dudosa no se avisa: lo más probable es que fuera buena.
 *
 * `dismissed` son las claves (`issueKey`) de los avisos que el usuario ha
 * descartado porque no eran errores: siguen en la lista, marcados.
 */
export function measureIssues(
  numbers,
  doubts,
  lengthChecks,
  edited = new Set(),
  dismissed = new Set()
) {
  const issues = [];
  for (const number of numbers) {
    const doubt = edited.has(number) ? null : doubts.get(number);
    const length = lengthChecks.get(number);
    const add = (kind, text) => {
      const key = issueKey(number, kind);
      issues.push({ key, number, kind, text, dismissed: dismissed.has(key) });
    };
    if (length && !length.ok) add("length", length.reason);
    if (doubt?.bar && !length?.ok) add("bar", doubt.bar);
    if (doubt?.symbols) add("symbols", doubt.symbols);
  }
  return issues;
}

/**
 * Avisos sin descartar agrupados por compás, en el orden de `numbers`:
 * `Map<número, { level, reasons[] }>`; `level` es el aviso más grave
 * ("length", "bar" o "symbols"). Los argumentos son los de `measureIssues`.
 */
export function combineDoubts(
  numbers,
  doubts,
  lengthChecks,
  edited = new Set(),
  dismissed = new Set()
) {
  const combined = new Map();
  for (const issue of measureIssues(numbers, doubts, lengthChecks, edited, dismissed)) {
    if (issue.dismissed) continue;
    const entry = combined.get(issue.number);
    if (entry) entry.reasons.push(issue.text);
    else combined.set(issue.number, { level: issue.kind, reasons: [issue.text] });
  }
  return combined;
}
