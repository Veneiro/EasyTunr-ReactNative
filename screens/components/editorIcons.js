/**
 * Iconos de la barra del editor dibujados en SVG: los símbolos musicales de
 * Unicode (𝅘𝅥 𝄽…) no vienen en todas las fuentes, y en el WebView de Android
 * pueden salir como cuadros vacíos.
 */
import React from "react";

const ICON = { width: 20, height: 26, viewBox: "0 0 20 28" };
const FLAGS = { eighth: 1, "16th": 2, "32nd": 3, "64th": 4 };

/** Figura (`type`: whole, half, quarter, eighth, 16th, 32nd, 64th) como en la barra de MuseScore. */
export function NoteIcon({ type }) {
  const hollow = type === "whole" || type === "half";
  return (
    <svg {...ICON} aria-hidden="true">
      <ellipse
        cx="8"
        cy="22"
        rx="4.6"
        ry="3.3"
        transform="rotate(-20 8 22)"
        fill={hollow ? "none" : "currentColor"}
        stroke="currentColor"
        strokeWidth={hollow ? 1.8 : 1}
      />
      {type !== "whole" && (
        <line x1="12.3" y1="21" x2="12.3" y2="3" stroke="currentColor" strokeWidth="1.4" />
      )}
      {Array.from({ length: FLAGS[type] || 0 }, (_, i) => (
        <path
          key={i}
          d={`M12.3 ${3 + i * 4} q5 3 4 8`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      ))}
    </svg>
  );
}

/** Silencio de negra. */
export function RestIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <path
        d="M8 3 l5 6 l-4 4 l5 6 c-3 -1 -6 0 -4 5 c-4 -3 -3 -7 1 -6 l-5 -5 l4 -4 z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Ligadura de dos notas. */
export function TieIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 28" aria-hidden="true">
      <ellipse cx="6" cy="20" rx="3.6" ry="2.6" fill="currentColor" />
      <ellipse cx="20" cy="20" rx="3.6" ry="2.6" fill="currentColor" />
      <path d="M5 15 q8 -8 16 0" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

/** Lápiz: modo escritura de notas (N). */
export function PencilIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <path
        d="M3 25 l1.5 -6 l11 -14 l4.5 3.5 l-11 14 z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path d="M3 25 l1.5 -6 l4.5 3.5 z" fill="currentColor" />
    </svg>
  );
}
