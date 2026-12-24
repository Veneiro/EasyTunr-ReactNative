# Bocetos del rediseño de la interfaz

Bocetos de todas las pantallas de EasyTunr para el rediseño de diciembre de 2026. El razonamiento, el sistema visual, el estado de cada pantalla y la viabilidad de las secciones nuevas están en [docs/memoria/diseno-interfaz.md](../memoria/diseno-interfaz.md).

- **`bocetos/`**: una página HTML por pantalla. Se abre con doble clic en cualquier navegador y no necesita nada más (las fuentes se cargan de Google Fonts; sin conexión se ve con la fuente del sistema). Los botones principales enlazan con la pantalla siguiente, así que se puede recorrer el flujo.
- **`capturas/`**: la misma pantalla en PNG, lista para usar como figura en la memoria (móvil a 780 × 1688 px, el doble de 390 × 844; ordenador a 1440 × 900).
- **Original editable:** lienzo de diseño de Claude, privado del autor: https://claude.ai/artifact/9Q3SeQiUKMJf6XPr4msqBr. Si se cambia el lienzo, hay que volver a exportar estas copias.

Son **bocetos, no la app**: los datos son de ejemplo y algunas pantallas enseñan funciones que todavía no existen (marcadas en el documento de diseño).

## Sistema visual

| Pantalla | HTML | Captura |
|----------|------|---------|
| Sistema visual (colores, tipografía, componentes) | [Main.html](bocetos/Main.html) | [Main.png](capturas/Main.png) |

## Móvil

| Pantalla | HTML | Captura |
|----------|------|---------|
| Acceso | [M-Login.html](bocetos/M-Login.html) | [M-Login.png](capturas/M-Login.png) |
| Crear cuenta | [M-Registro.html](bocetos/M-Registro.html) | [M-Registro.png](capturas/M-Registro.png) |
| Inicio | [M-Inicio.html](bocetos/M-Inicio.html) | [M-Inicio.png](capturas/M-Inicio.png) |
| Revisar páginas | [M-Captura.html](bocetos/M-Captura.html) | [M-Captura.png](capturas/M-Captura.png) |
| Procesando | [M-Procesando.html](bocetos/M-Procesando.html) | [M-Procesando.png](capturas/M-Procesando.png) |
| Error de conversión | [M-Error.html](bocetos/M-Error.html) | [M-Error.png](capturas/M-Error.png) |
| Biblioteca | [M-Biblioteca.html](bocetos/M-Biblioteca.html) | [M-Biblioteca.png](capturas/M-Biblioteca.png) |
| Acciones y exportar | [M-Acciones.html](bocetos/M-Acciones.html) | [M-Acciones.png](capturas/M-Acciones.png) |
| Revisión rápida | [M-Editor.html](bocetos/M-Editor.html) | [M-Editor.png](capturas/M-Editor.png) |
| Biblioteca vacía | [M-Vacia.html](bocetos/M-Vacia.html) | [M-Vacia.png](capturas/M-Vacia.png) |
| Audio a partitura | [M-Audio.html](bocetos/M-Audio.html) | [M-Audio.png](capturas/M-Audio.png) |
| Cuenta | [M-Cuenta.html](bocetos/M-Cuenta.html) | [M-Cuenta.png](capturas/M-Cuenta.png) |
| Papelera (nuevo) | [M-Papelera.html](bocetos/M-Papelera.html) | [M-Papelera.png](capturas/M-Papelera.png) |
| Entrar en el ordenador con QR (nuevo) | [M-VincularQR.html](bocetos/M-VincularQR.html) | [M-VincularQR.png](capturas/M-VincularQR.png) |

## Ordenador

| Pantalla | HTML | Captura |
|----------|------|---------|
| Acceso | [D-Login.html](bocetos/D-Login.html) | [D-Login.png](capturas/D-Login.png) |
| Inicio | [D-Inicio.html](bocetos/D-Inicio.html) | [D-Inicio.png](capturas/D-Inicio.png) |
| Biblioteca | [D-Biblioteca.html](bocetos/D-Biblioteca.html) | [D-Biblioteca.png](capturas/D-Biblioteca.png) |
| Nueva conversión | [D-Nueva.html](bocetos/D-Nueva.html) | [D-Nueva.png](capturas/D-Nueva.png) |
| Editor | [D-Editor.html](bocetos/D-Editor.html) | [D-Editor.png](capturas/D-Editor.png) |
| Audio a partitura | [D-Audio.html](bocetos/D-Audio.html) | [D-Audio.png](capturas/D-Audio.png) |
| Papelera (nuevo) | [D-Papelera.html](bocetos/D-Papelera.html) | [D-Papelera.png](capturas/D-Papelera.png) |
| Entrar con el móvil (nuevo) | [D-Vincular.html](bocetos/D-Vincular.html) | [D-Vincular.png](capturas/D-Vincular.png) |
| Cuenta y ajustes | [D-Cuenta.html](bocetos/D-Cuenta.html) | [D-Cuenta.png](capturas/D-Cuenta.png) |
