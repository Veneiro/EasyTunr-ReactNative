/**
 * Datos de la sesión para las pantallas: el correo del usuario y cómo cerrar la
 * sesión. Lo proporciona App.js, que es quien gestiona el ciclo de vida del token.
 */
import { createContext, useContext } from "react";

export const SessionContext = createContext({ email: null, signOut: () => {} });

export const useSession = () => useContext(SessionContext);

/** Nombre para el saludo: la parte del correo antes de la @, con mayúscula inicial. */
export function displayName(email) {
  const local = String(email || "").split("@")[0];
  if (!local) return "";
  const first = local.split(/[._-]/)[0] || local;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** Saludo según la hora: «Buenos días» (6–14 h), «Buenas tardes» (14–21 h) o «Buenas noches». */
export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 6 && hour < 14) return "Buenos días";
  if (hour >= 14 && hour < 21) return "Buenas tardes";
  return "Buenas noches";
}
