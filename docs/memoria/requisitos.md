# Requisitos

> Borrador para el capítulo 4 (Análisis). Estado a 6 dic 2026.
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

### Captura y conversión
| ID | Requisito | Estado |
|----|-----------|--------|
| RF-10 | Capturar una partitura con el escáner de documentos del sistema (recorte, perspectiva, varias páginas). | 🟡 (varias páginas, en development build; el escaneo de varias páginas falta probarlo en el móvil) |
| RF-11 | Subir una foto desde la cámara o la galería, o varias como páginas de una partitura (varias fotos seguidas con la cámara, o varias imágenes de la galería o del ordenador). | ✅ |
| RF-12 | Subir un PDF (también multipágina). | ✅ (página a página con progreso y resultado unido; probado de extremo a extremo con copisteria) |
| RF-13 | Poner nombre a la partitura al subirla. | ✅ |
| RF-14 | Convertir la imagen a MusicXML de forma asíncrona y ver el progreso (estado y tiempo transcurrido). | ✅ |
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
| RNF-07 | Mantenibilidad | Arquitectura por capas (API → servicios → motores OMR); lint y formato automáticos (ESLint, Prettier, Ruff); convenciones documentadas. | CI (semana G). |
| RNF-08 | Fiabilidad | Pruebas automáticas del backend y del modelo del editor en CI. | Cobertura en CI. 🟡 Modelo del editor, modo escritura, atajos y deshacer/rehacer con Jest y formatos de exportación con Jest (147 pruebas); backend con pytest (36: tareas, unión de páginas, conversión de PDF con un motor falso, exportación con Verovio); falta la CI. |
| RNF-09 | Despliegue | Backend reproducible con Docker Compose; GPU opcional. | `docker compose up` en una máquina limpia. |
| RNF-10 | Extensibilidad | Añadir un motor OMR nuevo sin tocar la API (patrón Strategy). | ✅ copisteria añadido así (`server/omr/`). |
| RNF-11 | Licencias | Dependencias compatibles con la publicación del código (Verovio LGPL-3.0, copisteria Apache-2.0). | Revisión de licencias. |

## 4. Casos de uso principales

```mermaid
flowchart LR
  U((Usuario))
  U --- CU1[CU-1 Escanear y convertir una partitura]
  U --- CU2[CU-2 Revisar y corregir una partitura]
  U --- CU3[CU-3 Gestionar la biblioteca]
  U --- CU4[CU-4 Exportar o compartir]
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
- **Alternativas:** 5a. Sale sin guardar: el editor avisa.

### CU-3 · Gestionar la biblioteca
Listar con miniaturas, reordenar arrastrando y borrar con confirmación.

### CU-4 · Exportar o compartir
Desde la biblioteca o el editor, «Exportar» → PDF, MIDI o MusicXML de la última versión guardada. En web se descarga; en el móvil se abre el menú de compartir del sistema (guardar en Archivos, correo, WhatsApp, abrir en MuseScore…). Si el editor tiene cambios sin guardar, avisa antes.
