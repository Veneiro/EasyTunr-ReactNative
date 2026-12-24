# EasyTunr — Planning del TFG

> Documento vivo. Marca las casillas `[x]` según avances y apunta lo hecho en el **Registro de progreso** al final.
> Inicio del plan: **18 nov 2026** · Replanificado: **5 dic 2026** · Entrega objetivo: **mediados de febrero 2027** (⚠️ confirmar fecha de depósito real de la universidad).

---

## Pendiente del autor (fuera del código)
- [ ] **Fotos para la evaluación (E4/E5)**. Detalle en [eval/README.md](../eval/README.md).
  1. Imprimir los 5 PDF de `eval/dataset/print/`: `beethoven-chelo`, `mozart-violin`, `bach-coral`, `joplin-piano`, `schumann-piano`. Si no están, se regeneran con `eval/build_pages.py`.
  2. Fotografiar cada página en 4 condiciones: `plana`, `inclinada`, `poca_luz`, `curvada`. Hacerlo con el escáner de la app (`escaner`) y, si da tiempo, también con la cámara normal (`camara`). Son unas 20–40 fotos.
  3. Dejarlas en `eval/dataset/images/` como `<pieza>-<fuente>-<condición>.jpg` (p. ej. `bach-coral-escaner-curvada.jpg`), o pasárselas a Claude diciendo cuál es cuál.
  4. Con las fotos: `add_photos.py` → `predict.py` con cada motor (copisteria 2m, 28m y Clarity) → `evaluate.py`. Con los resultados se rellenan E4 y E5 en `docs/memoria/experimentos.md` y el capítulo de evaluación.
- [ ] Consultar la normativa de TFG de la escuela: fechas de depósito y defensa, plantilla de la memoria y trámites con firma del tutor.
- [ ] Probar en el móvil el editor nuevo (modo escritura de MuseScore, barras de unión, avisos de los compases corregidos) y la revisión de avisos (panel «Avisos», ◀ ▶, «Ignorar», exportar con cambios sin guardar).
- [x] **Capturas de la interfaz actual antes de empezar el rediseño** (web y móvil: acceso, inicio, foto, conversiones, editor, audio). Hacen falta para comparar antes y después en la memoria; después de la fase 1 ya no se podrán sacar sin volver atrás en git.
- [x] Revisar los bocetos del rediseño ([docs/diseno/](diseno/README.md)). Papelera y acceso con QR quedan como propuestas para después.
- [ ] **`npm install` en Windows** (entra `@react-navigation/bottom-tabs`, `expo-font` y las fuentes; sale `react-native-paper`) y probar el rediseño en la web y en el móvil. Hace falta regenerar el development build por `expo-font`.
- [ ] Reconstruir la imagen del servidor (`docker compose build server`, por Verovio y Cairo de la exportación) y regenerar el development build (`expo-sharing`); después, probar «Exportar» en el móvil.

---

## 1. Idea y enfoque

**EasyTunr**: sacas el móvil, haces una foto a una partitura y obtienes un **MusicXML** lo más preciso posible, que puedes **corregir** con un editor integrado para dejarlo perfecto. Una sola base de código (Expo) para:

- **Móvil (eje central):** captura muy sencilla (escáner de documentos del sistema), conversión, revisión y correcciones rápidas.
- **Web / tablet / PC:** biblioteca y corrección cómoda en pantalla grande.

**Mensaje del TFG** (Ingeniería del Software): no se trata de superar el estado del arte en OMR (es un problema de investigación abierto) ni de competir en funciones con editores completos (MuseScore, Aria). La aportación es:

1. Un **sistema completo y bien diseñado** (requisitos, arquitectura, pruebas, despliegue, metodología).
2. Que **integra un modelo OMR existente** (Clarity-OMR) en el servidor y **mejora sus resultados** con una captura y un preprocesado adecuados.
3. Que permite **corregir los errores de forma eficiente** con un editor centrado en la corrección, igual en móvil y en web.
4. Y que lo **demuestra con métricas**: precisión (A/B y comparativa con otras herramientas) y estudio de usabilidad con usuarios.

---

## 2. Alcance

### Dentro (MVP)
- **Captura en móvil** con el escáner de documentos del sistema (VisionKit en iOS, ML Kit Document Scanner en Android): recorte, perspectiva y varias páginas → PDF/imagen.
- Subida de foto (cámara/galería) o PDF multipágina → MusicXML (también desde la web).
- Preprocesado de imagen en el servidor con OpenCV (perspectiva, enderezado, contraste) para fotos que no vienen del escáner (galería, web).
- Procesamiento asíncrono con estado de la tarea persistente.
- Biblioteca de partituras del usuario (ya existe: listar, ordenar, borrar).
- **Editor de corrección**, un único componente web (Verovio) usado en la web directamente y en la app con *DOM components* de Expo:
  - Seleccionar nota/silencio → cambiar altura, duración, alteración; borrar/insertar.
  - Cambiar armadura y compás.
  - Deshacer/rehacer.
  - Guardar versiones en el backend.
  - Exportar MusicXML / MIDI / PDF.
  - En móvil: revisión y correcciones rápidas (interfaz táctil simplificada); en pantalla grande: edición completa.
- Autenticación JWT (ya existe).

### Lo que te diferencia (si da tiempo, en este orden de prioridad)
1. ✅ Imagen original al lado del editor (debajo en móvil), con el compás seleccionado resaltado en la imagen.
2. ✅ Resaltar los símbolos donde el modelo tiene poca confianza (hecho por compás con copisteria, D9).
3. Reproducción MIDI.

### Fuera (trabajo futuro en la memoria)
- Conversión de audio → MusicXML (el código existente se queda pero no se amplía).
- Reconocimiento en el propio dispositivo (sin conexión), como hace Aria: se discute en la memoria como alternativa de arquitectura.
- Entrenar o reentrenar un modelo OMR propio.
- Editor de composición completo (varias voces complejas, letra, articulaciones avanzadas…).
- Publicación en App Store / Google Play (basta con builds de desarrollo para la demo y el estudio).

---

## 3. Decisiones

| # | Decisión | Propuesta | Estado |
|---|----------|-----------|--------|
| D1 | Plataforma | Expo (React Native): app móvil para captura y revisión + web para corrección cómoda; editor compartido como componente web (DOM component en nativo). Se descartó migrar a React + Vite porque el móvil es el eje central (5 dic). | ✅ decidido |
| D2 | Audio → MusicXML | Congelado, trabajo futuro | ✅ decidido |
| D3 | Librería de dibujo del editor | **Verovio** (toolkit WASM). El MusicXML (DOM) es la fuente de verdad; Verovio solo dibuja. Frente a OSMD: arranca el doble de rápido en móvil, se lee mejor en pantalla estrecha y da la temporización MIDI (para reproducir y resaltar). Como contrapartida pesa más (2,4 MB comprimido frente a 0,39 MB) y es LGPL-3.0. | ✅ decidido (6 dic, probado en web y en un móvil real) |
| D4 | Cola de tareas | Estado en Mongo (colección `tasks`, TTL 7 días) y hilos; al arrancar, las interrumpidas pasan a fallidas con mensaje claro. RQ/Celery descartados (el motor ya convierte de una en una) | ✅ implementado (6 dic) |
| D5 | Métrica de precisión | **OMR-NED** con musicdiff (comparable con copisteria) + **F1 de notas** propio alineando con LCS (robusto a barras de más); además compases mal y tiempo por página | ✅ implementado (6 dic) en `eval/` |
| D6 | Metodología | Scrum con sprints de 1–2 semanas + GitHub Projects | ⏳ |
| D7 | Captura en móvil | Escáner de documentos nativo con `react-native-document-scanner-plugin` (ML Kit / VisionKit) → requiere development build, no Expo Go | ✅ probado en Android (6 dic) |
| D8 | Motor OMR | Motor intercambiable detrás de `omr/` (patrón Strategy): **Clarity-OMR** y **copisteria** (KobiMusic, Python, Apache-2.0, modelos copista-2m/28m). Se elige el motor por defecto según la comparativa con el conjunto de prueba. | ✅ implementado (6 dic): copisteria 2m por defecto; se revisa con la comparativa de la semana H |
| D9 | Confianza del OMR en el editor | Script propio que ejecuta copisteria y exporta el compás de cada símbolo (`confidence.json`); el editor sombrea los compases dudosos y pide el compás si el motor lo ha deducido | ✅ implementado (6 dic) |
| D10 | Comandos de edición | Cada comando localiza su elemento por posición en el documento (no por referencia) y guarda el compás o la parte, según lo que toque la edición | ✅ implementado (6 dic) |
| D11 | Duración de los compases | Avisar de los compases que no cuadran y de los que solo cuadran con el relleno invisible del OMR; «unir compás» quita la barra y el relleno | ✅ implementado (6 dic) |
| D12 | Manejo del editor | Igual que MuseScore 4 (atajos, modo escritura con cursor, barra de herramientas) sobre el motor propio; se descarta integrar Aria/MuseScore (nativo, sin web, GPL v3) | ✅ implementado (6 dic) |
| D13 | Varias páginas | Transcribir cada página por separado (progreso, saltar las ilegibles) y unir los MusicXML en el servidor (`score_merge.py`), para los dos motores | ✅ implementado (6 dic) |
| D14 | Exportar | PDF y MIDI generados en el servidor con Verovio (como el editor) + CairoSVG; en el móvil, menú de compartir (`expo-sharing`) | ✅ implementado (6 dic) |
| D15 | Rediseño de la interfaz | Sistema visual propio (paleta violeta más sobria, contraste AA) y navegación adaptable: barra inferior en el móvil, menú lateral en pantalla ancha. No se quita ninguna sección. Bocetos de todas las pantallas en `docs/diseno/` | ✅ implementado (7 dic, fases 1–3) |
| D16 | Papelera | Borrado lógico (`deleted_at`) y purga a los 30 días al listar y al arrancar | 💡 propuesta (7 dic) |
| D17 | Entrar con el móvil | QR de un solo uso al estilo WhatsApp Web + sesiones registradas y revocables | 💡 propuesta (7 dic) |
| D19 | Corregir lo que no son notas | Paletas como las de MuseScore 4 sobre el modelo propio (`scoreMarks.js`): dinámicas, articulaciones, barras, repeticiones, saltos, clave, armadura, compás, insertar/borrar compases; clave y armadura con «releer las notas» | ✅ implementado (7 dic) |
| D20 | Agrupaciones de notas y lo que faltaba del editor | Grupos irregulares (convertir, agrupar lo que leyó el OMR, separar y fundir), barras de unión, notas de adorno, ornamentos, arpegio, textos y tempo, copiar/pegar y repetir compases (`scoreTuplets.js`, `scoreBeams.js`, `scoreClipboard.js`) | ✅ implementado (7 dic) |
| D21 | Preprocesado de fotos | OpenCV en tres pasos que solo actúan si hace falta (perspectiva, inclinación, luz); apagado por defecto hasta los resultados de E5 | ✅ implementado (24 dic) |
| D18 | Estado de revisión | Lo manda el editor (que calcula los avisos): sin abrir → «Sin revisar», con avisos → «En corrección», sin avisos → «Corregida»; los avisos falsos se pueden ignorar | ✅ implementado (7 dic) |

---

## 4. Estado actual del proyecto (5 dic 2026)

- **Frontend**: Expo SDK 58 / React Native 0.88 / React 19.3 / react-native-web. Pantallas: Login, Register, Home, Audio, PhotoConverter, Conversions. Código dividido en `screens/js` (lógica), `screens/views` (render), `screens/styles`; utilidades en `lib/`.
- **Backend**: Flask con app factory y blueprints (`server/api/`), lógica en `server/services/`, JWT, MongoDB (archivos en disco, `server/uploads/`), Swagger en `/docs`.
- **OMR**: Clarity-OMR en `server/clarity/` (pesos `yolo.pt` + `model.safetensors`, ignorados en git), llamado desde `omr/pipeline.py`. Preprocesado actual: solo rotación EXIF + redimensionar a ≤3500 px. La imagen original (normalizada a PNG) se conserva.
- **Docker**: `docker-compose.yml` (+ `docker-compose.gpu.yml` para NVIDIA). Scripts `wsl-*.sh`.
- **Audio**: librosa → music21 (funciona, fuera de alcance).
- **Calidad**: Prettier + ESLint (frontend) y Ruff (backend) configurados y sin avisos.
- ⚠️ La limpieza del 18 nov está **sin commit** y sin probar con Clarity real.

### Deuda técnica detectada
- [ ] Estado de las tareas (`services/tasks.py`) en memoria → se pierde al reiniciar y obliga a 1 worker. Persistir en Mongo.
- [x] `console.log` de depuración y código muerto (limpieza del 18 nov).
- [ ] Sin pruebas automáticas (ni backend ni frontend).
- [x] Sin CI → GitHub Actions *(24 dic)*.
- [x] La imagen original se borraba tras convertir → ahora se conserva (PNG normalizado o PDF).
- [ ] `expo-av` está obsoleto en Expo 55 (pantalla de audio). Fuera de alcance, pero migrar a `expo-audio` si da problemas.
- [x] Descarga del MusicXML solo en web (en nativo muestra un aviso) → en móvil, compartir/guardar con `expo-sharing` *(6 dic, con la exportación, D14)*.

### Referencias del estado del arte a revisar
- **Aria** (https://github.com/hdi200/aria): lector/editor de partituras para iOS/Android (SwiftUI + motor de MuseScore, GPL v3) con escáner OMR en beta. El reconocimiento es en el dispositivo y no publica métricas de precisión. Útil como **rival en la comparativa** y como referencia de captura (escáner de documentos del sistema).
- **ScoreScanner** (https://github.com/hdi200/ScoreScanner): el escáner de Aria. Paquete Swift (GPL-3.0) que recorta y endereza la foto, lee las notas con copista-2m (ONNX), los acordes y textos con PaddleOCR, y genera MusicXML más la posición de cada compás en la página. No reutilizable directamente (Swift + GPL), pero buena referencia de diseño.
- **copisteria** (https://github.com/kobimusic/copisteria): el motor que hay debajo de ScoreScanner. Python + PyTorch, Apache-2.0 (código y pesos). Imagen/PDF → MusicXML + `reading.json` con caja y confianza por símbolo. Modelos copista-2m (16 MB, ~5 s/página en CPU) y copista-28m. Métricas publicadas (OMR-NED, propias del autor): ~11 % de error en cuartetos escaneados, ~17 % en lieder, 31–38 % en piano; mejor que Audiveris y homr en sus pruebas. Entrenado y evaluado con escaneos, no con fotos de móvil. **Candidato a segundo motor (D8).**
- Audiveris, oemer, homr, Clarity-OMR, SMT (OMR); MuseScore (importación de PDF), Flat.io, Noteflight (editores).

---

## 5. Planning por semanas

> Del 18 nov al 5 dic solo se hizo la limpieza del código: el plan original va ~2 semanas tarde. Se recupera usando la Navidad como semanas de trabajo (ya no de colchón) y adelgazando el editor en móvil a "revisión + correcciones rápidas".

### ~~S1 · 18–24 nov — Alcance y análisis~~ → movido a la semana A

### Semana A · 5–11 dic — Asegurar la base y decisiones técnicas
- [x] Probar una conversión real con Clarity (web) y hacer commit de la limpieza (rama nueva).
- [x] Prueba rápida del editor: Verovio vs OSMD dibujando un MusicXML real de Clarity y seleccionando una nota, **en web y dentro de la app (DOM component) en un móvil real** → decidir D3.
- [x] Comprobar si Clarity da coordenadas o confianza por símbolo (para lo que te diferencia 1 y 2).
- [x] Prueba rápida de **copisteria** (2m y 28m) en Docker con las mismas partituras que Clarity: calidad, tiempo, y formato de `reading.json` (cajas/confianza por símbolo, compás) → D8.
- [x] Prueba rápida del escáner de documentos nativo en un development build (D7).
- [x] Borrador de requisitos (RF, RNF, casos de uso) y diagramas de arquitectura (componentes, despliegue, secuencia, datos) → [docs/memoria/](memoria/README.md).
- [x] Bocetos del rediseño de todas las pantallas (móvil y ordenador) y documento de diseño de la interfaz (D15) → [docs/memoria/diseno-interfaz.md](memoria/diseno-interfaz.md), [docs/diseno/](diseno/README.md).
- [ ] Consultar la normativa de TFG de la escuela: **fechas de depósito y defensa**, formato y plantilla de la memoria, y qué trámites necesitan la firma del tutor.
- [ ] Crear tablero en GitHub Projects con las tareas de este documento.

### Semana B · 12–18 dic — Pipeline robusto + base de evaluación
- [x] Captura con el escáner de documentos en la pantalla de conversión (móvil). *(hecho con D7; desde el 6 dic sube todas las páginas escaneadas)*
- [x] Persistir estado de tareas en Mongo (D4); progreso por página.
- [x] PDF multipágina: progreso por página y unir el resultado (D13; también varias fotos del escáner).
- [ ] Manejo de errores y mensajes claros al usuario.
- [ ] **Conjunto de prueba**: 20–40 páginas (fotos reales en distintas condiciones + PDFs limpios) con su partitura de referencia (MuseScore/IMSLP). Guardar en `eval/dataset/` (o fuera del repo si pesa). *(5 páginas de dominio público generadas con referencia exacta; faltan las fotos de las páginas impresas)*
- [ ] **Script de métricas** `eval/evaluate.py`: compara MusicXML predicho vs referencia → F1 de notas y **OMR-NED** (la métrica de copisteria, para que los números sean comparables). Obtener la **precisión de partida** de cada motor. *(scripts hechos y probados con el motor real; falta el conjunto de prueba para la precisión de partida)*
- [x] Motor OMR intercambiable en `omr/` (Clarity + copisteria, elegible por configuración) (D8).
- [ ] Memoria: empezar estado del arte (OMR, formatos MusicXML/MEI, editores, Aria).

### Semanas C–E · 19 dic – 8 ene (Navidad, ritmo algo menor) — Editor mínimo
- [x] Componente editor (web) con la librería elegida, integrado en web y en la app, con indicador de carga y precarga del WebView (la primera apertura en desarrollo tarda ~20 s).
- [ ] Medir la apertura del editor en una build de producción (la app escribe `[editor] abierto en … ms` en el log) → E2.
- [x] Modelo interno editable sobre el DOM del MusicXML (ids propios por nota; Verovio no conserva los del MusicXML, se emparejan por compás/voz/orden). Optimización si hace falta: redibujar solo la página visible (en un móvil real una página tarda ~70 ms; solo pesa con partituras largas o móviles lentos).
- [x] Selección de nota/silencio con ratón, teclado y toque, con los atajos de MuseScore (D12).
- [x] Insertar/borrar notas y silencios; alteraciones; armadura y compás. *(7 dic: armadura, compás y clave en mitad de la obra desde las paletas, D19; tresillos y demás grupos irregulares, barras de unión, notas de adorno, ornamentos, texto, tempo y copiar/pegar compases, D20)*
- [x] Deshacer/rehacer (patrón Command).
- [x] Guardar versión en backend (`PUT /sheets/<key>/musicxml`, historial de versiones) **sin pisar la salida original del OMR** (hace falta para las métricas y para medir cuánto corrige el usuario).
- [x] Exportar MusicXML / MIDI / PDF (en móvil, compartir). *(D14: desde la biblioteca y el editor)*
- [x] Pruebas unitarias del modelo del editor y de undo/redo (Jest). *(129 pruebas; se irán añadiendo con cada edición nueva)*
- [ ] Memoria: capítulos de análisis y diseño.

### Semanas F–G · 9 – 18 ene — Móvil, preprocesado y calidad
- [x] Interfaz de revisión rápida en móvil (táctil) sobre el mismo editor. *(7 dic: franja del aviso con arreglos rápidos y ◀ ▶, panel de avisos como hoja inferior, barra de figuras en una fila; falta probarla en un móvil real)*
- [x] Rediseño de la interfaz, fases 1–3 de [diseno-interfaz.md §8](memoria/diseno-interfaz.md#8-plan-de-implementación): fichas de diseño y componentes, navegación adaptable y pantallas existentes. *(7 dic; detalle en §11)*
- [ ] Rediseño, fase 4: renombrar, preferencias y refresco de la biblioteca. *(buscar y filtrar y los estados vacío y de error ya están)*
- [ ] 💡 Papelera (D16, RF-24) y entrar en la web con el móvil (D17, RF-04/05).
- [x] Preprocesado OpenCV en el servidor (fotos de galería/web), activable con flag para el A/B. *(24 dic, D21: `OMR_PREPROCESS`; apagado hasta medirlo)*
- [x] Imagen original al lado del editor con resaltado del compás (si da tiempo).
- [ ] Pruebas backend (pytest: auth, sheets, conversión con OMR simulado) *(empezadas: tareas, unión de páginas, conversión de PDF con un motor falso y exportación, 36 pruebas)* y de extremo a extremo en web (Playwright): login → subir → convertir → editar → exportar.
- [x] CI con GitHub Actions (lint + pytest + jest). *(24 dic: `.github/workflows/ci.yml`, en verde en GitHub)*

### Semana H · 19 – 25 ene — Evaluación
- [ ] Experimento A/B de precisión: foto sin tratar / escáner de documentos / preprocesado OpenCV (por condición: plana / inclinada / poca luz / curvada), para cada motor (Clarity, copisteria).
- [ ] **Comparativa** sobre el mismo conjunto de prueba: EasyTunr (con cada motor) vs Aria (beta) y, si es viable, MuseScore/Audiveris.
- [ ] Estudio con 5–8 usuarios (músicos): tiempo en corregir con EasyTunr vs transcribir desde cero en MuseScore + cuestionario **SUS** + comentarios.
- [ ] Tablas y gráficas para la memoria.

### Semanas I–J · 26 ene – 8 feb — Despliegue y memoria
- [ ] Despliegue en VPS con Docker Compose (HTTPS, secretos por variables de entorno) y builds de la app para la demo.
- [ ] Vídeo de demo (2–3 min): foto con el móvil → corrección → exportar.
- [ ] Memoria completa: implementación, pruebas, evaluación, conclusiones, trabajo futuro.
- [ ] Manual de usuario e instalación (anexos).

### Semana K · 9 – 15 feb — Cierre
- [ ] Revisión completa de la memoria (lectura propia en frío y, si es posible, de otra persona) y correcciones.
- [ ] Diapositivas de la defensa + ensayo.
- [ ] Depósito.

### Si vas justo, recorta en este orden
Actividad reciente y notificaciones del rediseño → entrar con el móvil (D17) → papelera (D16) → reproducción MIDI → resaltado de confianza → resaltado en la imagen → preprocesado OpenCV (si el escáner nativo ya da buena calidad) → comparativa con herramientas distintas de Aria. **Nunca recortar**: captura en móvil, editor de corrección, evaluación con métricas, pruebas, memoria.

---

## 6. Estructura propuesta de la memoria
1. Introducción (motivación, objetivos, estructura)
2. Estado del arte (OMR, formatos MusicXML/MEI, editores y apps existentes, incl. Aria)
3. Metodología y planificación (Scrum, sprints, costes, replanificación del 5 dic)
4. Análisis (requisitos, casos de uso)
5. Diseño (arquitectura, modelo de datos, API, diseño del editor compartido web/móvil, diseño de la interfaz, OMR en servidor vs en dispositivo)
6. Implementación (captura, pipeline, preprocesado, editor, despliegue)
7. Pruebas (unitarias, integración, extremo a extremo, CI)
8. Evaluación (precisión A/B, comparativa con otras herramientas, estudio de usuarios, SUS)
9. Conclusiones y trabajo futuro
- Anexos: manual de usuario, manual de instalación, API (Swagger)

> El material de trabajo para cada capítulo está en [docs/memoria/](memoria/README.md) (requisitos, arquitectura, decisiones, experimentos).
>
> Escribirla **de forma incremental cada semana**. Una memoria completa cuesta 3–4 semanas de trabajo efectivo.

---

## 7. Riesgos
| Riesgo | Mitigación |
|--------|------------|
| El editor se come el tiempo | Alcance limitado a corrección; librería de dibujo existente; en móvil solo revisión rápida |
| El editor web no funciona bien dentro de la app (DOM component / WebView) | Se valida en la semana A en un móvil real; plan B: editor solo en web y móvil limitado a captura + vista previa |
| Clarity no da coordenadas/confianza | Lo que te diferencia 1–2 pasa a trabajo futuro; resaltado por compás aproximado |
| Conversión lenta sin GPU | Cola asíncrona + progreso; GPU opcional (`docker-compose.gpu.yml`) |
| Builds nativos (development build, firma iOS) dan problemas | Priorizar Android para la demo y el estudio; iOS si hay tiempo |
| Pocas personas para el estudio | Reclutar pronto (conservatorio, bandas, amigos músicos) — empezar en las semanas C–E |
| Fecha de depósito antes de lo previsto | Confirmar en la normativa de la escuela (semana A) y comprimir H–K |
| Tutor sin seguimiento | Decisiones y resultados justificados por escrito en [docs/memoria/](memoria/README.md); avisarle por correo con antelación de los trámites que necesitan su firma (depósito) y guardar esos correos |
| Ya no hay colchón (Navidad se usa para trabajar) | Seguir el orden de recorte de §5 sin dudar |

---

## 8. Registro de progreso
<!-- Añade una línea por sesión de trabajo: fecha · qué se hizo · siguiente paso -->
- **2026-11-18** · Creado este planning. Siguiente: tareas del S1 (reunión con tutor, requisitos, prueba Verovio/OSMD).
- **2026-11-18** · Limpieza general: reparado el merge `5ab02ae` (el servidor no arrancaba y las conversiones fallaban), backend dividido en blueprints + servicios, `authFetch` común en el frontend, pantalla de audio adaptada a la API asíncrona, miniaturas con `AuthImage`, Prettier/ESLint/Ruff configurados, documentación actualizada. Verificado con una prueba de humo del backend (Mongo simulado + Clarity falso). Siguiente: probar la app real (web) con Clarity y seguir con el S1.
- **2026-12-05** · Replanificación: el móvil vuelve a ser el eje central (captura con escáner de documentos + revisión), se mantiene Expo (D1) con el editor como componente web compartido, Aria entra como referencia y rival en la comparativa, calendario reajustado (~2 semanas de retraso, Navidad pasa a ser de trabajo). Siguiente: commits de la limpieza y tareas de la semana A.
- **2026-12-05** · Conversión real con Clarity en Docker (CPU) de «Días de verano» (Helicón, escaneada): 166 s, 61 compases, armadura bien, compás leído como 2/2 en vez de 4/4, notas casi perfectas. Clarity no da coordenadas por nota (solo la caja del pentagrama en la etapa A). Prueba de copisteria con la misma imagen: copista-2m tarda 10 s y copista-28m 28 s (CPU, contando el arranque del contenedor). Compás 4/4 y armadura bien, 61 compases; los dos motores solo difieren en 4–6 compases, y en todos ellos copisteria se deja una nota y el compás queda incompleto. Clarity acierta esos compases. `reading.json` da por símbolo la clase, la confianza (`p`, `det`), el pentagrama/compás, la voz y el onset; las cajas en píxeles están en el `.html` (`SYMS`, con el mismo índice) y en `changes`. Esto cubre el resaltado de notas dudosas y la navegación imagen↔nota. Conclusión: copisteria se adopta como segundo motor (D8), mucho más rápido y con coordenadas; Clarity, más fiel en notas. Siguiente: prueba Verovio/OSMD y del escáner de documentos.
- **2026-12-06** · Prueba del editor (D3 → Verovio). Comparativa en web con la salida de Clarity: primer dibujo 263 ms (Verovio) frente a 285 ms (OSMD) en PC, y 769 ms frente a 1631 ms con la CPU ralentizada 4×; redibujar tras una edición, 70–90 ms en PC y ~0,7 s en móvil lento con las dos librerías; ninguna conserva los ids del MusicXML. Creado `ScoreView.dom.js` (componente DOM de Expo con Verovio: tocar nota con tolerancia, transponer y avisar a la parte nativa), probado en la app web y en un móvil real con Expo Go. Lección: en nativo, las funciones que se pasan como props llegan nuevas en cada render, así que no pueden ser dependencias de efectos (provocaban un bucle de recarga que deshacía las ediciones). Actualizado el proyecto al SDK 58 (React Native 0.88, React 19.3, Node 26): `expo-av` sustituido por `expo-audio`, iconos con `@react-native-vector-icons`, dependencias que faltaban instaladas y `android/`/`ios/` fuera de git (se generan con prebuild); `expo-doctor` sin avisos. Siguiente: prueba del escáner de documentos (D7) y requisitos y arquitectura para el tutor.
- **2026-12-06** · Documentación para la memoria en `docs/memoria/`: requisitos (RF/RNF con estado, casos de uso), arquitectura (componentes, secuencia de una conversión, despliegue, modelo de datos, API), registro de decisiones D1–D8 con su razonamiento y experimentos E1 (Clarity frente a copisteria) y E2 (Verovio frente a OSMD) con método y datos. El planning deja de depender de reuniones con el tutor. Siguiente: prueba del escáner de documentos (D7) y consultar la normativa de TFG (fechas).
- **2026-12-06** · Escáner de documentos (D7) en la pantalla de foto, probado con una development build de Android. Arreglo de las subidas desde el móvil: desde el SDK 56 el `fetch` de Expo no acepta `{ uri, name, type }` en FormData, así que los archivos van como `File` de expo-file-system. copisteria integrado como motor por defecto detrás de una interfaz común (`server/omr/`, patrón Strategy) con Clarity como alternativa; imagen Docker en Python 3.12. Primera prueba real (E3, foto de *Cumbias*): mucho más rápido y notas mayoritariamente bien, pero no lee el 2/4 impreso (lo deduce y lo oculta; MuseScore lo muestra como 2/2) y mete 3–4 compases sin sentido, que coinciden con barras de confianza casi nula. Siguiente: editor real conectado a la biblioteca (abrir una conversión, guardar versión) y resaltado de símbolos dudosos.
- **2026-12-06** · Editor conectado a la biblioteca: botón «Editar» en Conversiones que abre la partitura en el editor (Verovio) y «Guardar» que crea una versión nueva (`GET /sheets/<key>/score`, `PUT /sheets/<key>/musicxml`, servicio `services/scores.py`); la salida del OMR no se toca y la descarga da la última versión. Pendiente de probar en móvil. Siguiente: resaltar los símbolos de poca confianza de copisteria (`reading.json` no dice a qué compás pertenece cada símbolo: hay que exportar el compás desde el propio copisteria) y pedir el compás cuando el motor lo infiere.
- **2026-12-06** · Confianza del OMR en el editor (D9): `server/omr/copisteria_runner.py` ejecuta copisteria y exporta la confianza por compás (`confidence.json`). Comprobado en Docker con la foto de Cumbias: MusicXML idéntico, 61 de 61 compases cuadran, y los compases falsos 21–23 y 31–33 salen marcados. El editor sombrea los compases dudosos, explica el motivo al tocarlos, los recorre con ⚠ y pide confirmar el compás deducido. Siguiente: probarlo en el móvil con una conversión nueva, y después la imagen original junto al editor (las cajas ya están en `confidence.json`).
- **2026-12-06** · Imagen original junto al editor (RF-39): el runner de copisteria exporta también la caja de cada compás y el tamaño de la página (`confidence.json`, formato 2), y con los PDF se guarda la página renderizada. En pantalla ancha la imagen va a la izquierda del editor y en móvil debajo (se puede ocultar). Al seleccionar una nota o un compás, hace zoom sobre ese compás y lo recuadra. Las cajas se han comprobado dibujándolas sobre la foto de Cumbias. Siguiente: probarlo en el móvil, y después indicador de carga y precarga del editor, y deshacer/rehacer.
- **2026-12-06** · Indicador de carga del editor: tapa el editor hasta que la partitura está dibujada, con la fase («Abriendo el editor…» mientras el WebView descarga su código, «Cargando el motor de partituras…» mientras se compila Verovio), los segundos de espera a partir de 5 s y el error si falla. Precarga: Conversiones monta un ScoreView invisible que descarga el código del editor y compila Verovio. La app escribe en el log el tiempo total de apertura. También: Docker en WSL con GPU (`wsl-setup-gpu.sh`); hubo que quitar de `~/.docker/config.json` el `credsStore` que había dejado Docker Desktop. Siguiente: medir la apertura en el móvil, y deshacer/rehacer.
- **2026-12-06** · Deshacer/rehacer con el patrón Command. `editHistory.js` tiene `EditHistory` y el comando `editElement`, que guarda una copia del elemento antes y después del cambio y la restaura en el mismo nodo, así que la selección sigue valiendo. Deshacer hasta lo guardado vuelve a «Guardado». Las operaciones sobre el MusicXML pasan a `scoreModel.js`, sin nada de dibujo. Botones ↶ ↷ y teclado: Ctrl+Z, Ctrl+Y o Ctrl+Mayús+Z, ↑↓ para un semitono y Mayús+↑↓ para una octava. El cambio de compás también se deshace. Jest (`jest-expo/web`) con 29 pruebas del modelo y del historial (`npm test`). Siguiente: cambiar la duración, alteraciones e insertar/borrar notas.
- **2026-12-06** · Ediciones del editor:
  - **Figura y puntillo:** si la nueva duración no cabe en las divisiones, se multiplican en toda la parte; las barras de unión se reparan.
  - **Alteraciones ♭ ♮ ♯:** las alteraciones escritas del compás se recalculan según la armadura y las notas anteriores. Esto arregla un fallo: al transponer se perdía el sostenido.
  - **Nombre de nota con A–G:** un silencio pasa a ser nota.
  - **Insertar y borrar:** insertar duplica la nota; borrar convierte una nota en silencio, quita un silencio o quita una nota de un acorde.
  - **Teclado:** navegación con ← →, y paleta de botones para el móvil.
  - **Deshacer:** los comandos localizan su elemento por posición en el documento, así que se puede deshacer aunque otra edición haya restaurado el compás o la parte entera.
  - **Pruebas:** 47 con Jest, y una prueba aparte con Verovio en Node que dibuja la partitura de Cumbias editada sin errores.
  - **Siguiente:** avisar de los compases cuya duración no cuadra (RF-38) y unir compases partidos por barras falsas.
- **2026-12-06** · Compases que no cuadran (RF-38) y unir compases:
  - Cada compás se compara con su indicación de compás, siguiendo las voces con `backup`/`forward`.
  - Se avisa también de los que solo cuadran gracias al relleno invisible que pone copisteria. En Cumbias son 17 compases, entre ellos todos los de barras falsas (D11).
  - «Unir compás» (J) junta un compás con el siguiente en todas las partes y quita la barra y el relleno. Tras unir 21+22+23, se ve que aún falta media parte.
  - Los avisos se sombrean en rojo (duración), naranja (barra dudosa) o amarillo (símbolos), y se recalculan en cada edición.
  - Pruebas: 63 con Jest; Verovio dibuja Cumbias unida sin errores y con el mismo número de compases.
  - Siguiente: exportar (MusicXML/MIDI/PDF, compartir en móvil), o empezar el conjunto de prueba y el script de métricas (semana B, que va con retraso).
- **2026-12-06** · Editor con el manejo de MuseScore (D12). Se descartó usar Aria como base: es nativo, no tiene web y es GPL v3.
  - Atajos de MuseScore 4 sacados del manual oficial, en `editorKeys.js` con su prueba.
  - Modo escritura (N) con cursor (`scoreInput.js`):
    - A–G escribe con la figura elegida (1–7) sobrescribiendo, y lo que sobra queda como silencio.
    - 0 silencio; Mayús+A–G añade al acorde; Alt+2–9 añade un intervalo; T ligadura.
    - Ctrl+I modo inserción.
    - Se puede escribir sobre el relleno invisible del OMR, que es donde faltan notas.
  - Nuevas ediciones: octava (Ctrl+↑↓), grado (Alt+Mayús+↑↓), enarmonía (J), ligaduras, quitar con su tiempo (Ctrl+Supr).
  - Barra de herramientas como la de MuseScore, con iconos SVG, y botones Do…Si para el móvil.
  - Arreglo: los silencios invisibles descolocaban el emparejamiento nota↔dibujo.
  - Comprobado con Verovio en Node sobre tres conversiones reales: emparejamiento exacto en el piano de dos pentagramas antes y después de escribir; en Cumbias, al escribir sobre el relleno los avisos bajan de 18 a 7.
  - Prueba en navegador sin cabeza del recorrido completo (escribir, acorde, insertar, deshacer), sin errores.
  - Pruebas: 119 con Jest.
  - Siguiente: probarlo en el móvil; exportar (MusicXML/MIDI/PDF), o el conjunto de prueba y las métricas (semana B, con retraso).
- **2026-12-06** · Arreglos del editor tras probarlo:
  - **Barras de unión automáticas** al escribir corcheas o figuras menores, por partes del compás como en MuseScore. Los grupos que ya traía el OMR no se tocan.
  - **Corregir una figura mal leída** gasta el relleno invisible de detrás, así que el compás deja de avisar en vez de pasar a «sobra».
  - **Los compases corregidos** dejan de mostrar las dudas del motor, también tras guardar y volver a abrir: se comparan con la salida original del OMR, que ahora devuelve `GET /sheets/<key>/score`. Las comprobaciones de duración se hacen sobre la versión actual.
  - Pruebas: 129 con Jest; el endpoint, comprobado con el cliente de pruebas de Flask dentro del contenedor, y en el navegador cuatro corcheas escritas salen unidas de dos en dos.
  - Siguiente: probarlo en el móvil; exportar o la evaluación (semana B).
- **2026-12-06** · Evaluación (semana B, D5): `eval/` con `predict.py`, `evaluate.py` y `metrics.py`.
  - **`predict.py`:** convierte el conjunto de prueba dentro del contenedor del servidor con la misma función que la app. Es resumible y apunta el tiempo y los fallos.
  - **`evaluate.py`:** OMR-NED con musicdiff (agregado como hace copisteria, con los errores por tipo), F1 de notas propio con alineación LCS (no le afectan las barras de más), compases mal y tiempo. Saca las tablas en `results/summary.md`, por motor y por condición.
  - **Comprobado:** `predict.py` reproduce exactamente la conversión de la app (Cumbias: 240 notas y 61 compases), y las métricas dan 0/1 con páginas idénticas y vacía si falla el motor. 9 pruebas con pytest.
  - Las imágenes y referencias quedan fuera de git (derechos de autor y tamaño).
  - **Siguiente:** que el usuario reúna el conjunto de prueba (20–40 páginas con su referencia, ver `eval/README.md`) para sacar la precisión de partida (E4). Mientras, D4 (estado de las tareas en Mongo) y PDF multipágina.
- **2026-12-06** · Conjunto de prueba sin transcribir a mano:
  - **`eval/build_pages.py`** saca cinco páginas de obras de dominio público del corpus de music21 (chelo de Beethoven, violín de Mozart, coral de Bach, Joplin y Clara Schumann al piano). Las maqueta con MuseScore y toma como referencia el MusicXML que exporta el propio MuseScore, así que coincide con lo impreso. Cada página entra ya en PDF limpio.
  - **`eval/add_photos.py`** da de alta las fotos por su nombre (`<pieza>-<camara|escaner>-<condición>.jpg`).
  - **Siguiente:** el usuario imprime las cinco páginas y les hace fotos en las cuatro condiciones con la cámara y con el escáner; después, `predict.py` con cada motor y `evaluate.py` (E4).
- **2026-12-06** · Semana B: estado de las conversiones en Mongo (D4) y partituras de varias páginas (D13).
  - `TaskRegistry` guarda las tareas en la colección `tasks` (dueño, mensaje, progreso, TTL de 7 días). Al arrancar, las que estaban a medias pasan a `failed` con «El servidor se reinició durante la conversión…», en lugar del 404 de antes.
  - PDF y escaneos de varias páginas: cada página se transcribe por separado («Página 2 de 5…», `progress`) y `services/score_merge.py` une los MusicXML (partes por orden, compases renumerados, sin repetir clave/armadura/compás, silencios en las partes que falten). Las páginas ilegibles se saltan y se avisa. `/upload/photo` acepta varias imágenes; el escáner de la app sube todas las páginas.
  - Editor: la imagen original muestra la página del compás seleccionado, con botones de página.
  - Primeras pruebas del backend con pytest (27: tareas con mongomock, unión de páginas, conversión de PDF con un motor falso). De extremo a extremo en Docker con copisteria: PDF de 2 páginas en 32 s, 2 fotos en 21 s, y el reinicio deja la tarea como fallida con su mensaje.
  - **Siguiente:** probar el escaneo de varias páginas en el móvil; exportar (MusicXML/MIDI/PDF) o CI con las pruebas (semana G).
- **2026-12-06** · Selección múltiple en la galería (móvil) y en la web: varias imágenes se suben como páginas de una sola partitura, en el orden en que se tocan (en la web, ordenadas por nombre). No se mezcla un PDF con imágenes y hay un máximo de 20 (`lib/pageSelection.js`, con pruebas; Jest: 135). Con selección múltiple el selector del sistema no deja recortar; para eso está el escáner.
  - Varias fotos seguidas con la cámara: tras la primera, «Añadir foto» y «Añadir de la galería» suman páginas; se ven como miniaturas numeradas y cada una se puede quitar (✕). Así se pueden subir varias páginas también en Expo Go y en el navegador del móvil, donde no hay escáner. Jest: 139.
  - **Siguiente:** probar en el móvil el escaneo, la cámara y la galería con varias páginas.
- **2026-12-06** · Exportar a PDF, MIDI y MusicXML (D14), desde la biblioteca y desde el editor.
  - `GET /sheets/<key>/export/<formato>` exporta la versión vigente al vuelo con `services/score_export.py`: Verovio (la misma librería que el editor) da el MIDI y maqueta el PDF en A4; CairoSVG pasa cada página a PDF y pypdfium2 las junta. La imagen instala Cairo y la fuente Leipzig (sin ella, la figura del tempo salía como un cuadrado).
  - App: botón «Exportar» con menú de formato. En web se descarga; en el móvil se guarda en la caché y se abre el menú de compartir (`expo-sharing`). En el editor avisa si hay cambios sin guardar (evento `dirty` del editor).
  - Pruebas: pytest 36 (MIDI con sus notas, PDF de una y de varias páginas en A4, errores) y Jest 147 (formatos y nombre del archivo). De extremo a extremo en Docker: los tres formatos con su tipo y nombre, exporta la última versión guardada, 400/404/401. Coral de Bach: PDF en 0,5 s.
  - **Siguiente:** reconstruir la imagen y el development build y probarlo en el móvil; CI con las pruebas (semana G) o empezar la memoria.
- **2026-12-07** · Rediseño de la interfaz (D15), solo diseño, sin tocar código de la app:
  - Revisión de la interfaz actual: navegación con iconos sin texto, la misma maqueta en el móvil y en el ordenador, emojis como iconos, colores de estado sin contraste suficiente (verde 2,83:1, rosa 4,22:1).
  - Bocetos de **todas** las secciones, sin quitar ninguna (Audio vuelve a la navegación; la prueba del editor sigue en desarrollo): 14 pantallas de móvil, 9 de ordenador y el sistema visual. Paleta violeta más sobria (primario `#6D4AF0`), contraste AA medido en todos los textos (≥ 5,2:1).
  - Secciones nuevas propuestas con su viabilidad: Papelera (borrado lógico, ~1 día, D16) y entrar en la web con el móvil por QR al estilo WhatsApp Web, con sesiones revocables (~2–3 días, D17).
  - Documentación: `docs/memoria/diseno-interfaz.md` (motivación, sistema visual, navegación, inventario, viabilidad, plan por fases y cómo evaluarlo), `docs/diseno/` (HTML autónomo y captura PNG de cada pantalla), RF-04–06, RF-24–27, RNF-12–13, CU-5 y CU-6 en requisitos, y D15–D17 en decisiones.
  - **Siguiente:** que el autor revise los bocetos y saque capturas de la interfaz actual; después, fase 1 del rediseño (fichas de diseño y componentes).
- **2026-12-07** · Capturas de la interfaz actual antes del rediseño, en `docs/capturas/` (29 PNG): todas las pantallas (acceso, registro, inicio y menú de cuenta, audio, foto, procesando, biblioteca vacía y con una partitura, exportar, editor y prueba del editor) en ordenador (1440 × 900) y en móvil (390 × 844), con una cuenta de prueba y una conversión real. Se ven fallos que el rediseño debe corregir: el enlace del registro se corta en el móvil y la pantalla de foto se desborda en horizontal.
  - **Siguiente:** fase 1 del rediseño (fichas de diseño y componentes).
- **2026-12-07** · Rediseño de la interfaz implementado (D15, fases 1–3), sin cambiar la arquitectura:
  - **Base:** fichas de diseño en `theme.js`, fuentes Inter y Plus Jakarta Sans, y componentes comunes en `screens/components/ui/`.
  - **Navegación:** barra inferior en el móvil y menú lateral en pantalla ancha, con las mismas rutas. El editor va a pantalla completa. Salen `AppHeader` y `react-native-paper`.
  - **Pantallas:** todas rediseñadas: acceso, registro, inicio, nueva conversión (con procesando, lista y error), biblioteca (búsqueda, filtros, panel de acciones), editor (cabecera y colores de la barra), audio y Cuenta, que es nueva.
  - **Servidor:** el resultado de la conversión incluye `sheet_key`, así que «Revisar ahora» abre la partitura nueva en el editor (prueba nueva en `server/tests/test_conversion_result.py`).
  - **Fallos corregidos:**
    - En web, el editor empujaba la imagen original fuera de la pantalla (ya pasaba antes).
    - Nombres accesibles de los botones con icono.
    - Enlace del registro cortado y pantalla de foto desbordada en el móvil.
  - **Pruebas:** Jest pasa de 147 a 179 (estado de las partituras, fechas relativas, búsqueda, contraseña, saludo y una prueba de que la ayuda de atajos coincide con el editor). Lint, Prettier y Ruff sin avisos.
  - **Capturas «después»** en `docs/capturas/despues/`, sacadas con Playwright sobre la web exportada y la API simulada.
  - **Siguiente:** `npm install` en Windows y probarlo en el móvil real (development build); después, la fase 4 que queda (renombrar, preferencias, refresco).
- **2026-12-07** · Mejora general del editor para corregir deprisa antes de exportar (ideas de MuseScore 4 y de la hoja «Review Score Fixes» de Aria):
  - **Revisión de avisos:** panel «Avisos» (columna a la derecha en pantalla ancha, hoja inferior en el móvil) con pestañas «Por resolver» e «Ignorados»; ◀ ▶ y F8 / Mayús+F8 recorren los avisos en orden; franja del aviso actual con arreglos rápidos («Unir con el siguiente» si la barra es dudosa, «Escribir notas» si falta duración) e «Ignorar», que pasa al siguiente.
  - **Ignorar avisos falsos (D18):** cada aviso tiene una clave `<compás>:<tipo>`; ignorar y restaurar se deshacen como cualquier edición y se guardan con la partitura.
  - **Estado en la biblioteca (D18):** «Sin revisar» (sin abrir), «En corrección · N avisos» y «Corregida» (sin avisos), con filtro y recuento nuevos y «Por revisar» en Inicio. Servidor: `review` en la partitura, `PUT /sheets/<key>/review` y `review` opcional al guardar (sin versión nueva si el MusicXML no cambia).
  - **Manejo como MuseScore:** tocar el hueco de un compás lo selecciona (recuadro), ← → desde un compás seleccionado van a su primera nota, barra de estado abajo con la selección y el zoom (50–200 %, Ctrl+= / Ctrl+- / Ctrl+0, Ctrl+rueda; se recuerda), Ctrl+S guarda, botón «Hecho» para salir del modo escritura, y la partitura se vuelve a maquetar al cambiar el ancho.
  - **Exportar desde el editor** guarda antes los cambios pendientes (se exporta lo que se ve) y avisa si quedan avisos.
  - **Pruebas:** Jest 179 → 188 (lista de avisos e ignorados, comando de ignorar con deshacer, atajos nuevos, estados de la biblioteca); pytest 12 nuevas (`test_score_review.py`: versiones sin cambios y validación de la revisión). Recorrido completo en Chromium sin cabeza a 1280 px y 390 px (abrir → F8 → ignorar → guardar → deshacer → exportar → zoom), sin errores de consola.
  - **Siguiente:** probarlo en el móvil real; RF-42/43 en la memoria (capítulo del editor) y medir en el estudio de usuarios cuántos avisos se ignoran (falsos positivos).
- **2026-12-07** · Editor: corregir todo lo que no son notas (D19, RF-44), tomando como modelo las paletas de MuseScore 4 y lo que edita Aria:
  - **`scoreMarks.js`** (modelo, sin dibujo): dinámicas y reguladores (cambiar de tipo, invertir, alargar al compás siguiente), staccato, staccatissimo, tenuto, acento, marcato, calderón, ligaduras de expresión, barras (doble, final, discontinua), repeticiones, casillas (se alargan aplicándolas en el compás siguiente), segno, coda, To Coda, Fine, D.C., D.C. al Fine, D.S., D.S. al Coda, cambios de clave, armadura y compás en mitad de la obra, e insertar o borrar compases en todas las partes.
  - **Releer las notas** al cambiar clave o armadura, para cuando el OMR las leyó mal: se conserva la posición en el pentagrama y las alteraciones escritas, y cambian las alturas. Sin esa casilla, como MuseScore: las alturas se conservan.
  - **Paletas** (botón «Paletas» o F9): a la derecha en pantalla ancha y debajo de la partitura en el móvil (antes, la hoja tapaba la partitura y no se podía tocar el compás de debajo). «En la selección» lista las marcas de la nota y del compás con ✕, «Invertir» y «Alargar». Tocar una dinámica, un texto o una casilla en la partitura abre sus marcas. Los avisos de «símbolos dudosos» llevan un acceso a las paletas.
  - **Atajos de MuseScore:** S ligadura de expresión, Mayús+S/V/N/O staccato, acento, tenuto y marcato, < y > reguladores, Insert inserta un compás, y Ctrl+Supr con un compás seleccionado lo borra.
  - **Pruebas:** Jest de 188 a 211 (18 de `scoreMarks`: dinámicas, reguladores, saltos, barras, repeticiones, casillas de varios compases, clave y armadura con y sin releer, compás, insertar y borrar, deshacer y firma de compás; y atajos). Recorrido en Chromium sin cabeza a 1280 px y 390 px: dinámica, staccato, ligadura y regulador por teclado, barra final, casilla, D.C. al Fine, clave de Fa releída, insertar y borrar compás, tocar una dinámica y quitarla, deshacer. Verovio dibuja todo y no hay errores de consola.
  - **Siguiente:** probarlo en el móvil real con una conversión que tenga errores de dinámicas o repeticiones; después, tresillos (frecuentes en los errores del OMR).
- **2026-12-07** · Editor: agrupaciones de notas y lo que faltaba para corregir sin salir a MuseScore (D20, RF-45, RF-46):
  - **Grupos irregulares** (`scoreTuplets.js`): convertir una nota en dosillo, tresillo, cuatrillo, quintillo, seisillo, septillo, nonillo o una proporción a medida (Ctrl+2–9, como MuseScore; en modo escritura crea el grupo en el cursor con la figura elegida); **agrupar** 3/5/6/7 notas ya escritas (el error típico del OMR: tres corcheas sin tresillo hacen que el compás se pase); quitar el grupo fundiéndolo en una figura o **separarlo** (las notas vuelven a su duración normal). Las divisiones de la parte se multiplican cuando hace falta. Se puede escribir dentro de un grupo nota a nota (conserva figura y corchete) y Supr conserva el corchete.
  - **Barras de unión** (`scoreBeams.js`): automática, empezar grupo, unir a la anterior y sin barra; las notas sueltas a propósito no las vuelve a unir la barra automática.
  - **Notas de adorno** (acciaccatura con /, appoggiatura), **ornamentos** (trino, mordentes, grupetos, trémolo), arpegio, respiración y cesura.
  - **Texto y tempo:** textos habituales (rit., a tempo, dolce, pizz.…) y libres, en la nota o al principio del compás; tempo con metrónomo, texto («Allegro») y `<sound tempo>`.
  - **Copiar, pegar y repetir compases** (`scoreClipboard.js`; Ctrl+C, Ctrl+V, R).
  - **Pruebas:** Jest de 211 a 240 (`scoreGroups.test.js`: grupos con reescalado de divisiones, agrupar arregla la duración del compás, fundir/separar, escribir y borrar dentro de un tresillo, barras, adornos, ornamentos, textos, tempo, copiar/pegar y deshacer/rehacer; y atajos). Recorrido en Chromium sin cabeza a 1280 px y 390 px: Ctrl+3, «Separar» y deshacer, trino, acciaccatura y Supr, rit., tempo, Ctrl+C/Ctrl+V y R, sin errores de consola.
  - **Siguiente:** probarlo en el móvil real con una conversión con tresillos; quedan fuera voces nuevas, letra y selección de rangos.
- **2026-12-24** · Editor: silencios de relleno del OMR a la vista (remate de lo que quedó a medias el 7 dic; el editor no llegaba a abrirse por constantes e imports sin definir):
  - Los huecos que deja el OMR (`<forward>` y silencios ocultos) se dibujan **en gris**, se pueden seleccionar y se borran con Supr; el aviso de duración ofrece «Quitar relleno». Se guardan como silencios invisibles.
  - **Pruebas:** Jest de 240 a 246 (`scorePadding.test.js`). En Chromium sin cabeza: abrir, borrar el relleno, deshacer y «Quitar relleno», sin errores de consola. Backend: 50 con pytest; se corrigen 4 de `test_tasks.py` que usaban una fecha fija y fallaban al pasar la caducidad de 7 días.
  - **CI** (`.github/workflows/ci.yml`): en cada push y pull request, tres trabajos: frontend (ESLint, Prettier, Jest), backend (Ruff, pytest, sin las dependencias de los modelos OMR) y evaluación (Ruff, pytest). Probada en local sobre una copia limpia del repositorio.
  - Retirada la pantalla temporal «Prueba del editor», que dependía de archivos que no están en git.
  - **Siguiente:** ver la CI en verde, probar en el móvil real, hacer las fotos de la evaluación (E4/E5) y el preprocesado con OpenCV.
- **2026-12-24** · CI en verde en GitHub y preprocesado de fotos con OpenCV (D21, RF-15):
  - `services/image_preprocess.py`: recorte y perspectiva, inclinación y luz; cada paso solo actúa si hace falta. Se activa con `OMR_PREPROCESS=true` (servidor) o `--preprocess` (`eval/predict.py`).
  - **Comprobado** con fotos simuladas a partir de los PDF de evaluación y con las fotos reales de *Cumbias*: la hoja sale entera y recta. Aún **no** se ha medido si mejora la transcripción.
  - **Pruebas:** pytest de 50 a 67. La CI instala también OpenCV.
  - **Siguiente:** fotos de la evaluación y A/B con y sin preprocesado (E5); después, el estado del arte de la memoria.
