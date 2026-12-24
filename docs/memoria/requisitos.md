# Requisitos

> Borrador para el capítulo 4 (Análisis). Estado a 7 dic 2026.
> **Estado:** ✅ implementado · 🟡 parcial · ⏳ pendiente · 💡 opcional (si da tiempo).

## 1. Actores

| Actor | Descripción |
|-------|-------------|
| Usuario no registrado | Puede registrarse e iniciar sesión. |
| Usuario | Músico (estudiante, intérprete de banda/orquesta, profesor) que quiere pasar una partitura en papel a formato digital editable. Usa sobre todo el móvil para capturar y la web para corregir con calma. |
| Motor OMR | Sistema externo (Clarity-OMR, copisteria) que convierte una imagen en MusicXML. Se ejecuta en el servidor. |

## 2. Requisitos funcionales

### Cuenta y sesión
| ID | Requisito | Estado |
|----|-----------|--------|
| RF-01 | Registrarse con correo y contraseña (mínimo 6 caracteres). | ✅ |
| RF-02 | Iniciar y cerrar sesión. | ✅ |
| RF-03 | Mantener la sesión: renovación del token y cierre por inactividad o caducidad. | ✅ |
| RF-04 | Entrar en la web sin escribir la contraseña, escaneando con el móvil (que ya tiene la sesión abierta) un código QR de un solo uso. | 💡 (propuesta del rediseño; viabilidad en [diseno-interfaz.md §6.2](diseno-interfaz.md#62-entrar-en-el-ordenador-con-el-móvil-rf-04-y-sesiones-abiertas-rf-05--coste-medio-23-días)) |
| RF-05 | Ver las sesiones abiertas (dispositivo, cómo se inició) y cerrar cualquiera. | 💡 (necesita registrar y poder revocar los tokens) |
| RF-06 | Cambiar la contraseña. | 💡 |

### Captura y conversión
| ID | Requisito | Estado |
|----|-----------|--------|
| RF-10 | Capturar una partitura con el escáner de documentos del sistema (recorte, perspectiva, varias páginas). | 🟡 (varias páginas, en development build; el escaneo de varias páginas falta probarlo en el móvil) |
| RF-11 | Subir una foto desde la cámara o la galería, o varias como páginas de una partitura (varias fotos seguidas con la cámara, o varias imágenes de la galería o del ordenador). | ✅ |
| RF-12 | Subir un PDF (también multipágina). | ✅ (página a página con progreso y resultado unido; probado de extremo a extremo con copisteria) |
| RF-13 | Poner nombre a la partitura al subirla. | ✅ |
| RF-14 | Convertir la imagen a MusicXML de forma asíncrona y ver el progreso (estado y tiempo transcurrido). | ✅ (con el rediseño: pasos, página actual y, al terminar, «Revisar ahora» abre la partitura en el editor) |
| RF-15 | Preprocesar en el servidor las fotos que no vienen del escáner (perspectiva, enderezado, contraste). | ⏳ |
| RF-16 | Elegir el motor OMR (Clarity-OMR o copisteria), por configuración del servidor. | ✅ |
| RF-17 | Que el estado de una conversión sobreviva a un reinicio del servidor. | ✅ (D4: estado en Mongo; las interrumpidas pasan a fallidas con un mensaje claro) |

### Biblioteca
| ID | Requisito | Estado |
|----|-----------|--------|
| RF-20 | Ver la lista de partituras convertidas con miniatura de la imagen original. | ✅ |
| RF-21 | Reordenar la lista (arrastrar en web y en móvil). | ✅ |
| RF-22 | Borrar una partitura y sus archivos. | ✅ |
| RF-23 | Descargar el MusicXML. | ✅ |
| RF-24 | Papelera: lo borrado se puede restaurar durante 30 días; después se elimina con sus archivos. | 💡 (propuesta del rediseño; viabilidad en [diseno-interfaz.md §6.1](diseno-interfaz.md#61-papelera-rf-24--coste-bajo-1-día)) |
| RF-25 | Cambiar el nombre de una partitura. | ⏳ |
| RF-26 | Buscar por nombre y filtrar la biblioteca (sin revisar, corregidas, audio). | ✅ (en el cliente, sin tildes ni mayúsculas; `lib/sheetInfo.js`) |
| RF-27 | Ver en la biblioteca cuántos compases dudosos tiene cada partitura. | 💡 (hace falta guardar un resumen de dudas por partitura) |

### Editor de corrección
| ID | Requisito | Estado |
|----|-----------|--------|
| RF-30 | Ver la partitura convertida en el editor, igual en web y en móvil. | ✅ (Verovio, se abre desde la biblioteca) |
| RF-31 | Seleccionar una nota o silencio con ratón, teclado o toque. | ✅ (toque/ratón; con teclado, los atajos de MuseScore: ← → elemento, Ctrl+← → compás, Alt+↑↓ nota del acorde; D12) |
| RF-32 | Cambiar altura, duración y alteración de una nota. | ✅ (semitono, octava, grado y enarmonía; figura y puntillo; ♭ ♮ ♯; ligaduras) |
| RF-33 | Insertar y borrar notas y silencios. | ✅ (modo escritura como en MuseScore: sobrescribe o inserta con Ctrl+I, acordes e intervalos; Supr deja un silencio y Ctrl+Supr quita con su tiempo; D12) |
| RF-34 | Cambiar armadura y compás. | 🟡 (confirmar o corregir el compás que deduce el motor) |
| RF-35 | Deshacer y rehacer. | ✅ (patrón Command, botones y Ctrl+Z / Ctrl+Mayús+Z) |
| RF-36 | Guardar la versión corregida sin perder la salida original del OMR. | ✅ (cada guardado es una versión nueva) |
| RF-37 | Exportar a MusicXML, MIDI y PDF (en móvil, compartir). | ✅ |
| RF-38 | Avisar de compases cuya duración no cuadra con el compás (errores típicos del OMR). | ✅ (también los que solo cuadran con relleno invisible del OMR; D11) y unir compases partidos por una barra falsa |
| RF-39 | Ver la imagen original junto al editor, con el compás seleccionado resaltado. | ✅ (al lado en web, debajo en móvil; zoom al compás; solo copisteria da las cajas) |
| RF-40 | Resaltar los símbolos con poca confianza del modelo (copisteria la da por símbolo). | ✅ (por compás, con el motivo al tocarlo; D9) |
| RF-41 | Reproducir la partitura (MIDI). | 💡 |
| RF-42 | Estado de revisión de cada partitura según sus avisos: «Sin revisar» (sin abrir), «En corrección» (abierta con avisos) y «Corregida» (sin avisos). | ✅ (D18) |
| RF-44 | Corregir lo que no son notas: dinámicas y reguladores, articulaciones, calderón y ligaduras de expresión, barras de compás, repeticiones y casillas, saltos (D.C., D.S., Coda, Fine), cambios de clave, armadura y compás, e insertar o borrar compases. | ✅ (paletas como las de MuseScore, F9; D19) |
| RF-45 | Grupos irregulares: convertir una nota en tresillo u otro grupo (también a medida), agrupar notas ya escritas, separarlas o fundirlas, y escribir dentro del grupo. | ✅ (Ctrl+2–9 y paletas; D20) |
| RF-46 | Barras de unión, notas de adorno, ornamentos y arpegio, textos y tempo, y copiar, pegar y repetir compases. | ✅ (paletas; Ctrl+C/V, R, /; D20) |
| RF-43 | Ignorar un aviso que no es un error (y restaurarlo), y recorrer y listar todos los avisos con arreglos rápidos. | ✅ (panel «Avisos», F8 / ◀ ▶, «Unir con el siguiente», «Escribir notas»; D18) |

### Fuera de alcance
Conversión de audio a MusicXML (el código existente se mantiene pero no se amplía), reconocimiento en el dispositivo sin conexión, entrenar modelos OMR, editor de composición completo y publicación en tiendas. Se justifican en [decisiones.md](decisiones.md).

## 3. Requisitos no funcionales

| ID | Categoría | Requisito | Cómo se comprueba |
|----|-----------|-----------|-------------------|
| RNF-01 | Portabilidad | Una sola base de código para Android, iOS y web; el editor es un único componente web. | Mismo componente probado en web y en móvil (hecho, ver [experimentos.md](experimentos.md#e2)). |
| RNF-02 | Rendimiento | El editor dibuja una partitura de una página en < 1 s en un móvil de gama media (con el editor ya cargado), y una edición se ve en < 300 ms. Abrir el editor por primera vez tarda < 3 s en una build de producción. | Medición en el dispositivo. ✅ en un móvil real: 64 ms de primer dibujo y 71 ms por edición (una página). Con la CPU ralentizada 4×: ~0,8 s y ~0,7 s. Primera apertura: ~20 s en desarrollo (descarga desde Metro) y ~1 s después; pendiente medir en producción. |
| RNF-03 | Rendimiento | Una conversión de una página termina en < 60 s en CPU. | Medición en el servidor. ✅ con copisteria (10–28 s en E1); Clarity tarda 166 s. |
| RNF-04 | Precisión | Medir la precisión de cada motor con un conjunto de prueba propio (F1 de notas y OMR-NED) y la mejora por captura/preprocesado. | 🟡 `eval/predict.py` + `eval/evaluate.py` listos (D5); falta el conjunto de prueba. |
| RNF-05 | Usabilidad | Corregir una partitura en el editor debe ser más rápido que escribirla desde cero; SUS ≥ 70 en el estudio con usuarios. | Estudio con usuarios (semana H). |
| RNF-06 | Seguridad | Contraseñas con bcrypt; API con JWT; cada usuario solo accede a sus partituras y tareas; errores de la API sin detalles internos. | Pruebas de la API. |
| RNF-07 | Mantenibilidad | Arquitectura por capas (API → servicios → motores OMR); lint y formato automáticos (ESLint, Prettier, Ruff); convenciones documentadas. | CI en `.github/workflows/ci.yml`; pendiente de su primera ejecución en GitHub. |
| RNF-08 | Fiabilidad | Pruebas automáticas del backend y del modelo del editor en CI. | Cobertura en CI. 🟡 Modelo del editor, modo escritura, atajos y deshacer/rehacer con Jest y formatos de exportación con Jest (246 pruebas); backend con pytest (50: tareas, unión de páginas, conversión de PDF con un motor falso, revisión, exportación con Verovio); CI escrita, pendiente de su primera ejecución en GitHub. |
| RNF-09 | Despliegue | Backend reproducible con Docker Compose; GPU opcional. | `docker compose up` en una máquina limpia. |
| RNF-10 | Extensibilidad | Añadir un motor OMR nuevo sin tocar la API (patrón Strategy). | ✅ copisteria añadido así (`server/omr/`). |
| RNF-11 | Licencias | Dependencias compatibles con la publicación del código (Verovio LGPL-3.0, copisteria Apache-2.0). | Revisión de licencias. |
| RNF-12 | Accesibilidad | Contraste WCAG 2.2 AA (≥ 4,5:1 en texto normal), objetivos táctiles ≥ 44 × 44 px, iconos con etiqueta y estados que no dependen solo del color. | Contrastes calculados en [diseno-interfaz.md §3](diseno-interfaz.md#3-sistema-visual) (todos ≥ 5,2:1 en el rediseño); ✅ implementado en la app: iconos ocultos a los lectores de pantalla, botones de icono con etiqueta y objetivos de 44 px (`screens/components/ui/`). |
| RNF-13 | Usabilidad | Interfaz adaptada a cada uso: en el móvil, escanear a un toque desde cualquier pantalla; en pantalla ancha, menú lateral y editor con la imagen original y los avisos a la vista. | Bocetos en [docs/diseno/](../diseno/README.md); ✅ implementado (navegación adaptable, D15); recuento de pasos y SUS en el estudio con usuarios. |

## 4. Casos de uso principales

```mermaid
flowchart LR
  U((Usuario))
  U --- CU1[CU-1 Escanear y convertir una partitura]
  U --- CU2[CU-2 Revisar y corregir una partitura]
  U --- CU3[CU-3 Gestionar la biblioteca]
  U --- CU4[CU-4 Exportar o compartir]
  U --- CU5[CU-5 Recuperar una partitura de la papelera]
  U --- CU6[CU-6 Entrar en la web con el móvil]
  CU1 -.-> OMR((Motor OMR))
```

### CU-1 · Escanear y convertir una partitura (móvil)
- **Precondición:** sesión iniciada.
- **Flujo principal:**
  1. El usuario pulsa «Escanear partitura».
  2. Captura una o varias páginas con el escáner del sistema, que recorta y endereza.
  3. Pone nombre (opcional) y confirma.
  4. La app sube el archivo y muestra el progreso.
  5. El servidor convierte con el motor configurado y guarda el resultado en la biblioteca.
  6. La app avisa y ofrece abrir la partitura en el editor (CU-2).
- **Alternativas:**
  - 2a. Elegir una foto de la galería o un PDF; el servidor la preprocesa.
  - 5a. La conversión falla: se muestra el motivo y se puede reintentar.
  - 4a. La sesión caduca: se vuelve al login.

### CU-2 · Revisar y corregir una partitura
- **Precondición:** la partitura está en la biblioteca.
- **Flujo principal:**
  1. El usuario abre la partitura en el editor.
  2. El editor marca los compases sospechosos (duración incorrecta, poca confianza).
  3. El usuario selecciona una nota y cambia su altura, duración o alteración, o la borra o inserta otra.
  4. Puede deshacer y rehacer.
  5. Guarda: el servidor crea una versión nueva y conserva la original.
- **Alternativas:** 5a. Sale sin guardar: el editor pide confirmación (botón de volver, gesto o tecla atrás).

### CU-3 · Gestionar la biblioteca
Listar con miniaturas, reordenar arrastrando y borrar con confirmación.

### CU-4 · Exportar o compartir
Desde la biblioteca o el editor, «Exportar» → PDF, MIDI o MusicXML de la última versión guardada. En web se descarga; en el móvil se abre el menú de compartir del sistema (guardar en Archivos, correo, WhatsApp, abrir en MuseScore…). Si el editor tiene cambios sin guardar, avisa antes.

### CU-5 · Recuperar una partitura de la papelera (propuesta, RF-24)
- **Precondición:** la partitura se borró hace menos de 30 días.
- **Flujo principal:** el usuario abre la Papelera, ve lo borrado con los días que quedan y pulsa «Restaurar». La partitura vuelve a la biblioteca con todas sus versiones.
- **Alternativas:** «Borrar para siempre» o «Vaciar papelera» eliminan también los archivos, sin vuelta atrás. A los 30 días el servidor las elimina solo.

### CU-6 · Entrar en la web con el móvil (propuesta, RF-04)
- **Precondición:** sesión abierta en el móvil.
- **Flujo principal:**
  1. En la web, el usuario pulsa «Entrar con el móvil» y aparece un código QR que caduca en 2 minutos.
  2. En el móvil abre Cuenta › «Entrar en el ordenador con QR» y escanea el código.
  3. El móvil enseña qué navegador pide entrar y el usuario pulsa «Permitir acceso».
  4. La web entra con su sesión, que aparece en «Sesiones abiertas» (RF-05).
- **Alternativas:** 2a. El código caduca: se genera otro. 2b. Sin cámara: se escribe el código corto que aparece bajo el QR.
