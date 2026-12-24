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

/** Icono de trazo de 20 × 20 (estilo de la barra), con los hijos dentro del <svg>. */
function StrokeIcon({ children, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** Deshacer (`redo` lo voltea para rehacer). */
export function UndoIcon({ redo = false }) {
  return (
    <StrokeIcon>
      <g transform={redo ? "translate(24 0) scale(-1 1)" : undefined}>
        <path d="M9 14 4 9l5-5" />
        <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
      </g>
    </StrokeIcon>
  );
}

/** Triángulo de aviso. */
export function AlertIcon({ size = 18 }) {
  return (
    <StrokeIcon size={size}>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </StrokeIcon>
  );
}

/** Flecha (`direction`: -1 izquierda, 1 derecha). */
export function ChevronIcon({ direction = 1, size = 20 }) {
  return (
    <StrokeIcon size={size}>
      <path d={direction > 0 ? "m9 18 6-6-6-6" : "m15 18-6-6 6-6"} />
    </StrokeIcon>
  );
}

/** Aspa para cerrar. */
export function CloseIcon({ size = 18 }) {
  return (
    <StrokeIcon size={size}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </StrokeIcon>
  );
}

/** Marca de hecho. */
export function CheckIcon({ size = 18 }) {
  return (
    <StrokeIcon size={size}>
      <path d="M20 6 9 17l-5-5" />
    </StrokeIcon>
  );
}

/** Paletas (cuatro casillas, como el panel de MuseScore). */
export function PaletteIcon({ size = 18 }) {
  return (
    <StrokeIcon size={size}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </StrokeIcon>
  );
}
