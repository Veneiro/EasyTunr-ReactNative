# Diseño de la interfaz

> Para los capítulos 4 (Análisis), 5 (Diseño) y 6 (Implementación), y para la evaluación de usabilidad (capítulo 8). Estado a 7 dic 2026: fases 1–3 implementadas (§11).
> **Estado:** ✅ implementado · 🟡 parcial · ⏳ pendiente · 💡 opcional (si da tiempo).
>
> Los bocetos de cada pantalla están en [docs/diseno/](../diseno/README.md): una página HTML por pantalla, que se abre en el navegador sin nada más, y una captura PNG que sirve como figura para la memoria. El original editable es un lienzo de diseño de Claude, privado del autor (enlace en el README de la carpeta).

## 1. Motivación

La interfaz actual (dic 2026) se hizo pantalla a pantalla a medida que se añadían funciones. Funciona, pero no estaba pensada como conjunto ni para las dos formas de uso del proyecto: el móvil para capturar y revisar, y el ordenador para la biblioteca y la corrección con calma ([D1](decisiones.md#d1)). Problemas detectados al revisarla:

| Problema | Dónde | Consecuencia |
|----------|-------|--------------|
| Navegación con iconos sin texto en la cabecera (micrófono, cámara, carpeta, usuario). | `screens/components/AppHeader.js` | Hay que adivinar qué hace cada icono; en el móvil la cabecera es la única navegación. |
| Inicio con tres botones iguales y un panel centrado. | `HomeScreenView.js` | No destaca la acción principal (escanear) ni enseña qué hay pendiente. |
| La misma maqueta en el móvil y en el ordenador (un panel centrado sobre un degradado). | todas las vistas | En pantalla ancha se desaprovecha el espacio; la biblioteca solo cambia el número de columnas. |
| Emojis como iconos (🎵 📷 📚 🎤…) en títulos y botones. | vistas y `app.json` | Se ven distintos en cada sistema y restan aspecto profesional. |
| Colores de estado con poco contraste: el verde de éxito `#3DAA9A` da 2,83:1 sobre blanco y el rosa de error `#D64578` 4,22:1. | `screens/styles/theme.js` | No llegan al mínimo de WCAG 2.2 AA para texto normal (4,5:1). |
| Sin estados vacíos ni de error diseñados (solo un texto o un aviso del sistema). | Biblioteca, conversión | El usuario nuevo no sabe por dónde empezar; un fallo no dice qué hacer. |
| Funciones que el servidor ya da pero la interfaz no aprovecha: versiones, páginas saltadas, compases dudosos por partitura. | Biblioteca, editor | Información útil escondida. |

## 2. Objetivos y principios

1. **El móvil captura, el ordenador corrige.** La acción principal en el móvil (escanear) está siempre a un toque; en el ordenador se prioriza la biblioteca y un editor con la imagen original y los avisos a la vista.
2. **Una sola identidad, dos maquetas.** Mismos colores, tipografía, iconos y componentes; la navegación cambia según el ancho (barra inferior en el móvil, menú lateral en pantalla ancha).
3. **Mantener la paleta violeta** del proyecto, pero más sobria: un acento fuerte, fondos casi blancos, sin degradados.
4. **Cada estado tiene su color y su texto:** lista, con compases dudosos, procesando, error. Nunca solo color.
5. **Accesible por diseño:** contraste AA, objetivos táctiles de al menos 44 × 44 px, iconos con etiqueta.
6. **No quitar funciones.** Se conservan todas las secciones actuales, incluida la conversión de audio (que sigue sin ampliarse, [D2](decisiones.md#d2)). Las secciones nuevas se marcan como propuesta con su coste (§6).

## 3. Sistema visual

### Color

| Uso | Antes | Ahora | Contraste (WCAG) |
|-----|-------|-------|-----------|
| Primario (botones, selección) | `#7A5AF8` | `#6D4AF0` | blanco encima: 4,52 → **5,40** |
| Primario al pulsar / enlaces | `#5E3CD6` | `#5E3CD6` / `#4B2FC4` | `#4B2FC4` sobre blanco: 8,39 |
| Lila (acento secundario) | `#B48CFF` | `#B48CFF` | decorativo |
| Tinta (texto, menú lateral) | `#261A45` | `#1E1538` / `#1F1640` | texto sobre fondo: 13,87 → **15,84** |
| Texto secundario | `#5F4B8B` | `#5B4E7A` | sobre fondo: 6,37 → **6,86** |
| Fondo | `#F3ECFF` + degradado | `#F7F4FD` liso | — |
| Superficie / borde | `#FFFFFF` / `#D9CCFF` | `#FFFFFF` / `#E4DCF7` | — |
| Estado «Lista» | `#3DAA9A` (2,83 sobre blanco) | texto `#1F6F64` sobre `#E2F4F1` | **5,25** |
| Estado «Dudoso» | — | texto `#8A5300` sobre `#FFF1DC`; marca `#E8A23A` | **5,69** |
| Estado «Procesando» | — | texto `#4B2FC4` sobre `#EEE8FF` | **7,04** |
| Estado «Error» | `#D64578` (4,22 sobre blanco) | texto `#A42A55` sobre `#FCE6EE` | **5,82** |

Los contrastes se han calculado con la fórmula de luminancia relativa de WCAG 2.2. El primario antiguo cumplía por muy poco (4,52:1); el nuevo deja margen. Los colores de estado que deben distinguirse se diferencian también en claridad y siempre llevan texto («3 dudosos», «Error»), no solo color.

### Tipografía, forma e iconos
- **Títulos:** Plus Jakarta Sans 700–800. **Interfaz y texto:** Inter 400–600, 13–16 px (12 px como mínimo en etiquetas). Las dos son de Google Fonts (licencia OFL) y se cargan en Expo con `@expo-google-fonts`.
- **Radios:** 10–12 px en controles, 16 px en tarjetas, 20–24 px en paneles y hojas inferiores. **Sombras** solo en lo que flota (botón de escanear, menús, diálogos).
- **Iconos** de trazo uniforme en lugar de emojis. En la implementación se usarán las variantes *outline* de Material Design Icons, que ya están instaladas (`@react-native-vector-icons/material-design-icons`), para no añadir dependencias.
- **Objetivos táctiles** ≥ 44 × 44 px (Apple HIG pide 44 pt; Material, 48 dp; WCAG 2.2 exige 24 px en AA y 44 px en AAA).

### Componentes
Botón (primario, secundario, de texto), etiqueta de estado, tarjeta de partitura, fila de lista, campo de texto con etiqueta, interruptor, cabecera de pantalla, hoja inferior (móvil), diálogo (ordenador), estado vacío y aviso con acción («Deshacer»). Figuran en el tablero «Sistema visual» del lienzo.

## 4. Arquitectura de la navegación

- **Móvil (ancho < 1024 px):** barra inferior con cinco destinos: Inicio, Biblioteca, **Escanear** (botón central destacado), Audio y Cuenta. Cada destino tiene su pila de pantallas. Sustituye a los iconos de la cabecera actual.
- **Ordenador y tablet en horizontal:** menú lateral fijo con «Nueva conversión», Inicio, Biblioteca, Por revisar (con contador), Audio y Papelera; abajo, «Escanear con el móvil» y la cuenta. El editor ocupa toda la pantalla, sin menú, para dejar sitio a la imagen original y al panel de avisos.

```mermaid
flowchart LR
  subgraph Público
    Login[Acceso] --> Registro[Crear cuenta]
    Login --> QRweb[Entrar con el móvil · QR]
  end
  Login --> Inicio
  subgraph Privado
    Inicio --> Captura[Escanear / revisar páginas] --> Proc[Procesando] --> Edit[Editor]
    Proc -.falla.-> Error[Error de conversión] --> Captura
    Inicio --> Biblio[Biblioteca] --> Acc[Acciones: exportar, renombrar, papelera] --> Edit
    Biblio -.vacía.-> Vacia[Estado vacío] --> Captura
    Inicio --> Audio[Audio a partitura] --> Proc
    Inicio --> Cuenta[Cuenta y ajustes] --> Papelera
    Cuenta --> QRmovil[Entrar en el ordenador con QR]
  end
  QRmovil -. aprueba .-> QRweb
```

## 5. Inventario de pantallas

Una fila por sección. «Hoy» es el archivo actual que se rediseña; las secciones sin archivo son nuevas.

| Sección | Móvil | Ordenador | Hoy | Estado de lo que muestra el boceto |
|---------|-------|-----------|-----|-------------------------------------|
| Acceso | `M-Login` | `D-Login` | `LoginScreen` | ✅ funciones existentes (RF-02); rediseño ⏳ |
| Crear cuenta | `M-Registro` | pestaña en `D-Login` | `RegisterScreen` | ✅ RF-01; el medidor de seguridad y repetir la contraseña son solo cliente ⏳ |
| Inicio | `M-Inicio` | `D-Inicio` | `HomeScreen` | ✅ rediseñado: accesos directos, recientes y «sin revisar» (por versiones, §11); «Actividad» 💡 |
| Escanear y revisar páginas | `M-Captura` | `D-Nueva` | `PhotoConverter` | ✅ RF-10–13 (escáner, cámara, galería, PDF, varias páginas, nombre); girar/recortar una página 💡 |
| Procesando | `M-Procesando` | cola «En curso» de `D-Nueva` | `PhotoConverter` (estado de subida) | ✅ RF-14 (progreso por página y tiempo); la lista de fases depende de RF-15; seguir en segundo plano con aviso 💡 |
| Error de conversión | `M-Error` | fila de error en `D-Nueva` | avisos de `lib/notify.js` | 🟡 el servidor ya salta las páginas ilegibles y lo dice (D13); rehacer una sola página 💡 |
| Biblioteca | `M-Biblioteca` | `D-Biblioteca` | `ConversionsScreen` | ✅ rediseñada, con buscar, filtrar y contadores (RF-26); el recuento de compases dudosos por partitura (RF-27) 💡 |
| Biblioteca vacía | `M-Vacia` | — | texto «No hay partituras» | ⏳ solo interfaz |
| Acciones de una partitura | `M-Acciones` | menú de la tarjeta | botones de la tarjeta + `ExportMenu` | ✅ exportar (RF-37), ver original, abrir editor; renombrar ⏳; «Mover a la papelera» depende de §6.1 |
| Editor | `M-Editor` | `D-Editor` | `EditorScreen` + `ScoreView.dom.js` | ✅ RF-30–40; el panel «Por revisar» usa datos que ya calcula el editor; reproducir (RF-41) 💡 |
| Exportar | hoja de `M-Acciones` | menú en `D-Editor` | `ExportMenu` | ✅ RF-37 |
| Audio a partitura | `M-Audio` | `D-Audio` | `AudioScreen` | ✅ grabar y subir; solo cambia el aspecto (D2); forma de onda en directo 💡 |
| Papelera | `M-Papelera` | `D-Papelera` | — | 💡 nueva (§6.1) |
| Entrar con el móvil (QR) | `M-VincularQR` | `D-Vincular` | — | 💡 nueva (§6.2) |
| Cuenta y ajustes | `M-Cuenta` | `D-Cuenta` | menú de usuario de `AppHeader` | 🟡 cerrar sesión ✅; preferencias del editor ⏳; sesiones abiertas y cambiar contraseña 💡; atajos ✅ (salen de `editorKeys.js`) |
| Prueba del editor | — | — | — | ❌ retirada: era una pantalla temporal para elegir la librería de dibujo ([D3](decisiones.md#d3)) |

## 6. Secciones nuevas: viabilidad con el sistema actual

Las dos propuestas encajan con la arquitectura actual (API → servicios → Mongo) sin cambiarla. Lo que sigue es el análisis previo a implementarlas; si se hacen, el razonamiento pasa a [decisiones.md](decisiones.md) (D16, D17).

### 6.1 Papelera (RF-24) · coste bajo, ~1 día

**Situación actual.** Las partituras viven embebidas en el documento del usuario (`users.sheets`, `services/users.py`) y `DELETE /sheets/<key>` las quita de la lista y borra sus archivos en el acto (`remove_quietly`). No hay vuelta atrás.

**Propuesta: borrado lógico.**
- **Modelo:** campo `deleted_at` (fecha) en la partitura. Los archivos no se mueven. Las partituras antiguas, sin el campo, cuentan como no borradas.
- **API:**
  - `DELETE /sheets/<key>` pasa a poner `deleted_at` (antes borraba).
  - `GET /sheets` excluye las borradas; `GET /sheets/trash` las lista.
  - `POST /sheets/<key>/restore` quita `deleted_at`.
  - `DELETE /sheets/trash/<key>` y `DELETE /sheets/trash` hacen el borrado definitivo de hoy (archivos incluidos).
  - El resto de rutas (`score`, `export`, `musicxml`) responden 404 con una partitura borrada: basta con filtrar en `_find_sheet_by_key`.
- **Purga a los 30 días:** el índice TTL de Mongo que ya se usa para `tasks` no sirve aquí, porque solo caduca documentos enteros y las partituras están embebidas. Se purga de forma perezosa al listar y al arrancar el servidor, igual que `TaskRegistry` marca al arrancar las tareas interrumpidas. No hace falta un proceso programado.
- **Interfaz:** «Mover a la papelera» sustituye a «Borrar»; en lugar del diálogo de confirmación, un aviso con «Deshacer». Pantalla de papelera con los días que quedan.
- **Pruebas:** pytest con mongomock (ya se usa): borrar y que no aparezca; restaurar; purga con un reloj simulado; borrado definitivo con archivos.
- **Riesgos:** ninguno de arquitectura. Ocupa disco durante 30 días (aceptable).

### 6.2 Entrar en el ordenador con el móvil (RF-04) y sesiones abiertas (RF-05) · coste medio, ~2–3 días

**Idea.** Como WhatsApp Web: la web *sin sesión* enseña un código QR; el móvil, que ya tiene la sesión abierta, lo escanea y pulsa «Permitir acceso». La web entra sin escribir la contraseña. Encaja con el uso real: la cuenta se abre una vez en el móvil y el ordenador es secundario.

> Se descartó la idea inicial de los bocetos (vincular dos dispositivos que ya tienen sesión): con la misma cuenta, lo escaneado en el móvil ya aparece en la biblioteca web, así que vincular no aportaba nada. Para eso basta con que la biblioteca web se refresque sola (§7).

**Flujo propuesto:**
1. `POST /auth/qr` (sin JWT) crea un documento en una colección `qr_logins`: identificador aleatorio de ≥ 128 bits, código corto legible (por si no hay cámara), estado `pending`, navegador y caducidad a 2 min con índice TTL, como en `tasks`. El QR codifica ese identificador.
2. La web consulta `GET /auth/qr/<id>` cada 2 s, el mismo mecanismo de *polling* que ya usa el estado de las conversiones.
3. El móvil escanea, enseña qué dispositivo pide entrar y, al confirmar, llama a `POST /auth/qr/<id>/approve` con su JWT.
4. La siguiente consulta de la web recibe el token una sola vez, y el código queda gastado.

**Seguridad:**
- Un solo uso y 2 minutos de vida.
- Identificador imposible de adivinar.
- Confirmación explícita en el móvil, enseñando el navegador y el sistema que piden acceso. Es la defensa frente al *QRLjacking*: un atacante enseña su propio QR para que la víctima lo apruebe.
- Límite de intentos por IP.

**Sesiones abiertas (RF-05).** Para listar y cerrar sesiones hace falta algo que hoy no existe. Los JWT no se registran: `api/auth.py` tiene el manejador de respuesta `revoked_token_loader`, pero no `token_in_blocklist_loader`, así que no se puede revocar un token. La propuesta:
- una colección `sessions` (usuario, dispositivo, método de entrada, fecha de creación y último uso);
- un *claim* con el id de sesión en el token, que se conserva al renovarlo en `/auth/refresh`;
- un `token_in_blocklist_loader` que compruebe que la sesión sigue activa.

Esto también refuerza RNF-06: hoy un token robado vale hasta que caduca.

**Cliente:**
- El QR se genera en la web con `qrcode` (JavaScript puro; no necesita módulos nativos).
- En el móvil se escanea con `expo-camera` (lector de códigos de `CameraView`). Necesita development build, que ya se usa por el escáner de documentos (D7).
- Opcional: definir `scheme` en `app.json`, que hoy no tiene, para que la cámara del sistema abra la app directamente.

**Versión mínima si falta tiempo:** el QR de «Escanear con el móvil» solo abre la app o la web en el móvil (sin traspaso de sesión): ~2 h.

## 7. Otras mejoras de los bocetos y lo que necesitan

| Mejora | Qué hace falta | Coste |
|--------|----------------|-------|
| Buscar y filtrar la biblioteca | Solo cliente: `GET /sheets` ya devuelve todo. | bajo |
| Filtro «Por revisar», contadores y etiqueta «3 dudosos» en cada tarjeta | Un resumen de dudas por partitura. Hoy las dudas se calculan en el editor a partir de `confidence.json` y del MusicXML. Se puede guardar un recuento al convertir y recalcularlo al guardar una versión (el servidor ya tiene la confianza por compás). Hay que fijar qué cuenta como «lista». | medio |
| Renombrar | `PATCH /sheets/<key>` con `name`. | bajo |
| Fechas relativas («hace 5 min») | Ya existe `created_at` en cada partitura y `saved_at` en cada versión. | bajo |
| Refresco automático de la biblioteca web | Hoy se recarga al volver a la pantalla (`useFocusEffect`); añadir consulta periódica o al volver a la pestaña. | bajo |
| Preferencias del editor | Guardarlas en el dispositivo (AsyncStorage) y pasarlas como props al editor. | bajo |
| Cambiar contraseña | `POST /auth/password` con la actual y la nueva. | bajo |
| Fases de la conversión en la pantalla «Procesando» | El servidor ya informa el progreso por página y un mensaje; «Enderezar y limpiar» solo tiene sentido cuando exista el preprocesado (RF-15). | bajo |
| Aviso al terminar la conversión en segundo plano | Dentro de la app: comprobar al volver. Notificación del sistema: `expo-notifications` (push si la app está cerrada). | medio–alto 💡 |
| Rehacer una página ilegible | Sustituir la página y volver a unir (D13). | medio 💡 |
| Actividad reciente en el Inicio de escritorio | Registrar eventos (guardar, exportar, borrar): hoy las exportaciones no se registran. | medio 💡, recortable |
| Reproducir (RF-41) | Verovio da el MIDI y la temporización; falta un sintetizador en el navegador. Ya estaba previsto como opcional. | medio 💡 |
| Forma de onda al grabar audio | Medición del nivel en `expo-audio`. | bajo 💡 |

## 8. Plan de implementación

Por fases, de forma que cada una deje la app funcionando y se pueda parar en cualquiera. Ninguna toca el editor por dentro: su barra de herramientas (en `ScoreView.dom.js`) solo recibe los nuevos colores.

1. ✅ **Base:** fichas de diseño (colores, tipografía, espaciado, radios, sombras) en `screens/styles/theme.js`; fuentes; componentes comunes en `screens/components/ui/`. Se retiran `GradientBackground` y los emojis.
2. ✅ **Navegación:** barra inferior en el móvil (`@react-navigation/bottom-tabs`, dependencia nueva) y menú lateral en pantalla ancha, con un único árbol de rutas y una maqueta que cambia con `useWindowDimensions`.
3. ✅ **Pantallas existentes** con el nuevo diseño y sin cambios en el servidor: Acceso, Registro, Inicio, Escanear, Procesando, Biblioteca, Acciones/Exportar, envoltorio del editor, Audio y Cuenta (cerrar sesión).
4. 🟡 **Mejoras pequeñas:** buscar y filtrar ✅, estados vacío y de error ✅; faltan renombrar, preferencias y refresco automático.
5. **Papelera** (§6.1).
6. **Entrar con el móvil y sesiones abiertas** (§6.2).
7. **Opcionales:** resumen de dudas en la biblioteca, actividad, reproducir, notificaciones.

**Orden de recorte** si falta tiempo: 7 → 6 → 5. Las fases 1–3 son las que se ven en la defensa y en el estudio con usuarios.

## 9. Cómo se evaluará

- **Antes y después:** capturas de la interfaz actual frente a las nuevas, con los contrastes de §3. Las del «antes» ya están en [docs/capturas/](../capturas/) (7 dic 2026, cada pantalla en ordenador a 1440 × 900 y en móvil a 390 × 844); las del «después» están en [docs/capturas/despues/](../capturas/despues/) con los mismos nombres y tamaños (web exportada con datos de ejemplo; detalles en §11).
- **Pasos para la tarea principal** (escanear y convertir desde el Inicio): hoy, «Escanear Partitura» → «Escanear Documento» → escáner → «Subir N páginas»; con el rediseño, «Escanear» (en el Inicio o en la barra) → escáner → «Convertir». Se cuenta en el estudio con usuarios.
- **Estudio con usuarios (semana H):** cuestionario SUS (RNF-05, objetivo ≥ 70) y tiempo por tarea, con la interfaz nueva.

## 10. Proceso seguido

| Fecha | Paso |
|-------|------|
| 7 dic 2026 | Revisión de la interfaz actual (vistas, estilos, `theme.js`) y del backend para conocer qué datos hay. |
| 7 dic 2026 | Primera ronda de bocetos: sistema visual, flujo móvil (acceso, inicio, revisar páginas, procesando, biblioteca, revisión rápida) y tres pantallas de ordenador (biblioteca, nueva conversión, editor). |
| 7 dic 2026 | Revisión del autor: no quitar ninguna sección (vuelve Audio a la navegación), mantener Papelera y el QR como propuestas, rediseñar todas las secciones antes de implementar nada y documentarlo. |
| 7 dic 2026 | Segunda ronda: 23 pantallas en total (14 de móvil, 9 de ordenador) más el sistema visual; análisis de viabilidad de Papelera y QR (§6); el QR se replantea como «entrar en el ordenador con el móvil». Contrastes medidos. Capturas y HTML en `docs/diseno/`. |
| 7 dic 2026 | Implementación de las fases 1–3 (§11): fichas de diseño, componentes, navegación adaptable y todas las pantallas existentes, más las mejoras de la fase 4 que no necesitan servidor (buscar, filtrar, estados vacío y de error). Capturas «después» en `docs/capturas/despues/`. |

## 11. Implementación (fases 1–3)

Hecha el 7 dic 2026, sin cambiar la arquitectura: solo cambia el cliente, más un campo en el resultado de las conversiones (abajo).

### Qué se ha construido
- **Fichas de diseño** en `screens/styles/theme.js`: colores (los de §3), escala tipográfica (`type`), espaciado, radios, sombras, el ancho a partir del cual se usa la maqueta de escritorio (`WIDE_BREAKPOINT`, 1024 px) y el tamaño mínimo táctil (44 px). Las fuentes (Inter y Plus Jakarta Sans) se cargan en `App.js` con `expo-font`; si fallan, la app sigue con las del sistema.
- **Componentes comunes** en `screens/components/ui/`: `AppText`, `Button`, `IconButton`, `Icon`, `TextField`, `StatusChip`, `Notice`, `Card`, `ListRow`, `EmptyState`, `FilterChips`, `Sheet` (hoja inferior en el móvil y diálogo en pantalla ancha), `Screen`, `ScreenHeader`, `PageTitle`, `Logo` y el *hook* `useLayout`. Encima de ellos van los de la app: `AppNavigation`, `AuthLayout`, `SheetRow`, `SheetCard`, `SheetThumb`, `SheetActions`, `ExportFormats`, `ExportMenu` y `DropZone`.
- **Navegación** (`App.js`, `screens/components/AppNavigation.js`): una pila con las pestañas principales (Inicio, Biblioteca, Nueva conversión, Audio, Cuenta) y, encima, el editor a pantalla completa. Las pestañas usan `@react-navigation/bottom-tabs` con una barra propia: en el móvil, barra inferior con el botón de escanear en el centro (se oculta en el flujo de nueva conversión); en pantalla ancha, la misma barra se coloca a la izquierda (`tabBarPosition: "left"`) y se dibuja como menú lateral. Se retiran la cabecera antigua (`AppHeader`), el fondo degradado, la animación de entrada y `react-native-paper`, que solo usaba la cabecera.
- **Pantallas:**
  - Acceso y registro con maqueta común. El registro añade medidor de seguridad (orientativo) y repetir la contraseña, comprobados en el cliente; el servidor sigue validando.
  - Inicio distinto en el móvil (acción principal arriba) y en pantalla ancha (saludo, accesos, sin revisar y recientes). Los accesos abren directamente el escáner o el selector (parámetro `start`).
  - Nueva conversión con cuatro estados: elegir el origen, revisar las páginas, procesando (pasos, página actual y tiempo) y resultado. Si termina bien, ofrece «Revisar ahora»; si falla, explica el motivo y deja reintentar sin volver a elegir las páginas. En web se pueden soltar archivos arrastrándolos.
  - Biblioteca con búsqueda (sin tildes ni mayúsculas), filtros, contadores y un panel de acciones por partitura con los tres formatos de exportación a la vista. Sigue siendo ordenable arrastrando, pero solo con la lista completa: reordenar una lista filtrada no tendría un significado claro.
  - Editor con cabecera nueva (volver, versión, original, exportar). Pide confirmación al salir con cambios sin guardar (CU-2, 5a). Su barra de herramientas (componente web) usa los nuevos colores, y la selección pasa de rojo a violeta.
  - Audio: solo cambia el aspecto (D2). En pantalla ancha muestra además las conversiones de audio.
  - Cuenta (nueva; sustituye al menú de la cabecera): datos, atajos del editor y cerrar sesión.

### Decisiones tomadas al implementar
- **«Sin revisar» y «Corregida» en lugar de «Lista» y «N dudosos».** El servidor no guarda cuántos compases dudosos tiene cada partitura (se calculan en el editor), así que la biblioteca usa lo que sí sabe: si hay versiones guardadas desde el editor (`lib/sheetInfo.js`). Mostrar el número de dudas queda como RF-27.
- **Abrir el resultado al terminar.** `GET /conversion_status` devuelve ahora `sheet_key` en el resultado (`_completed_result` en `server/api/conversions.py`, con su prueba), y la app abre la partitura nueva en el editor con «Revisar ahora», también tras convertir un audio. Así se cumple el paso 6 de CU-1.
- **Lógica de presentación sin interfaz y probada:** estado, páginas, fechas relativas («hace 5 min»), búsqueda y recuentos (`lib/sheetInfo.js`), nombre y saludo (`lib/session.js`) y seguridad de la contraseña (`lib/passwordStrength.js`). La tabla de atajos que enseña Cuenta (`EDITOR_SHORTCUTS` en `editorKeys.js`) tiene una prueba que comprueba que cada atajo hace lo que dice, para que la ayuda no se quede desfasada. Son 32 pruebas nuevas: 179 en total con Jest.
- **Las secciones sin servidor no aparecen.** Papelera, entrar con el móvil, «Por revisar» del menú lateral y actividad reciente siguen siendo propuestas (§6 y §7). La interfaz no enseña nada que todavía no funcione.

### Fallos encontrados y corregidos al probar
- **En web, el editor empujaba la imagen original fuera de la pantalla.** La navegación de pila envuelve cada pantalla en un contenedor con `min-height: 100%` que crece con el contenido, y la partitura medía unos 3000 px. Se arregla con `cardStyle: { flex: 1 }` y con `minHeight: 0` en los paneles del editor. El fallo ya existía antes del rediseño.
- **Nombre accesible de los botones con icono.** En web, el carácter del icono (la fuente de iconos usa glifos) entraba en el nombre que leen los lectores de pantalla, como «󰐕 Nueva conversión». Los iconos se marcan con `aria-hidden`.
- **Fallos visibles en las capturas del «antes»:** el enlace del registro cortado en el móvil y la pantalla de foto desbordada en horizontal. Desaparecen con las maquetas nuevas (`02-registro-movil.png`, `05-foto-movil.png` del «después»).

### Cómo se ha comprobado
- `npm run lint` y Prettier sin avisos; 179 pruebas de Jest. Ruff y pytest del servidor, con las 2 pruebas nuevas.
- La app exportada a web (`expo export -p web`) recorrida con Playwright en móvil (390 × 844) y en escritorio (1440 × 900), con la API simulada y datos de ejemplo. Se cubren todas las pantallas y los estados de procesando, lista y error. De ahí salen las capturas de [docs/capturas/despues/](../capturas/despues/), con los mismos nombres que las del «antes». No hay captura de la prueba del editor porque la exportación es de producción y esa pantalla solo existe en desarrollo.
- **Pendiente:** probarlo en un móvil real (development build), sobre todo la barra inferior con la zona segura, el escáner lanzado desde el Inicio y la lista arrastrable nativa.
