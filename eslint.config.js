// Configuración de ESLint (reglas recomendadas de Expo + compatibilidad con Prettier).
// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["android/*", "ios/*", "server/*", "dist/*", "web-build/*", ".expo/*"],
  },
]);
