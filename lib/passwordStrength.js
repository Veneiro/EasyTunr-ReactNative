/**
 * Seguridad orientativa de una contraseña para el medidor del registro.
 * El servidor solo exige 6 caracteres (MIN_PASSWORD_LENGTH en server/api/auth.py);
 * esto solo ayuda a elegir una mejor.
 */
export const MIN_PASSWORD_LENGTH = 6;

/** `{ level, label }`: 0 vacía o corta, 1 débil, 2 aceptable, 3 buena. */
export function passwordStrength(password = "") {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { level: password ? 1 : 0, label: password ? "demasiado corta" : "" };
  }
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((regex) =>
    regex.test(password)
  ).length;
  if (password.length >= 10 && kinds >= 3) return { level: 3, label: "buena" };
  if (password.length >= 8 || kinds >= 2) return { level: 2, label: "aceptable" };
  return { level: 1, label: "débil" };
}
