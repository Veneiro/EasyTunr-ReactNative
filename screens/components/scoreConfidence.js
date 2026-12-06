/**
 * Compases dudosos a partir de la confianza que da el motor OMR.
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
 * Dudas por número de compás: `Map<number, { level, reasons[] }>`, donde `level`
 * es "bar" (la barra probablemente sobra) o "symbols" (algún símbolo dudoso).
 * Devuelve un mapa vacío si no hay confianza o no cuadra con el MusicXML.
 */
export function measureDoubts(confidence) {
  const doubts = new Map();
  if (!confidence?.aligned || !Array.isArray(confidence.measures)) return doubts;

  for (const measure of confidence.measures) {
    const reasons = [];
    let level = null;
    if (typeof measure.bar === "number" && measure.bar < BAR_DOUBT) {
      level = "bar";
      reasons.push(
        `Compás dudoso (barra al ${percent(measure.bar)}): puede que forme parte del compás anterior o del siguiente.`
      );
    }
    const symbols = (measure.symbols || [])
      .filter((symbol) => symbol.p < SYMBOL_DOUBT)
      .sort((a, b) => a.p - b.p);
    if (symbols.length) {
      level ||= "symbols";
      const list = symbols.map((s) => `${symbolName(s.cls)} (${percent(s.p)})`).join(", ");
      reasons.push(`Símbolos dudosos: ${list}.`);
    }
    if (level) doubts.set(String(measure.number), { level, reasons });
  }
  return doubts;
}
