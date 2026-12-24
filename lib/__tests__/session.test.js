import { displayName, greeting } from "../session";

test("displayName saca el nombre del correo", () => {
  expect(displayName("mateo@correo.com")).toBe("Mateo");
  expect(displayName("ana.garcia@uniovi.es")).toBe("Ana");
  expect(displayName("")).toBe("");
  expect(displayName(null)).toBe("");
});

test("greeting según la hora", () => {
  expect(greeting(new Date(2026, 11, 7, 9))).toBe("Buenos días");
  expect(greeting(new Date(2026, 11, 7, 17))).toBe("Buenas tardes");
  expect(greeting(new Date(2026, 11, 7, 23))).toBe("Buenas noches");
  expect(greeting(new Date(2026, 11, 7, 3))).toBe("Buenas noches");
});
