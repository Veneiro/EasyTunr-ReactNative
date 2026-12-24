import { passwordStrength } from "../passwordStrength";

test.each([
  ["", 0],
  ["abc", 1],
  ["abcdef", 1],
  ["abcdefgh", 2],
  ["abc123", 2],
  ["Partitura-2026", 3],
])("passwordStrength(%p) → nivel %i", (password, level) => {
  expect(passwordStrength(password).level).toBe(level);
});
