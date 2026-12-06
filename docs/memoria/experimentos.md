# Experimentos y mediciones

> Para los capítulos 2 (Estado del arte) y 8 (Evaluación). Cada experimento indica fecha, qué se probó (con versiones), la entrada, el método y los resultados, para poder repetirlo y citarlo. Son pruebas exploratorias con una sola partitura; la evaluación formal, con un conjunto de prueba y métricas, es la de la semana H.

## Material común
- **Partitura de prueba:** «Días de verano», particella de helicón (bombardino/tuba). Escaneada, 1700×2346 px, una página, 62 compases según el recuento a mano (los tres motores dan 61; pendiente de revisar con la referencia), sol mayor, 4/4.
- **Máquina:** PC de desarrollo con Windows 11 + WSL 2 (Ubuntu) + Docker, sin GPU en los contenedores (la RTX 3070 Ti no está configurada en Docker), así que todo se ejecuta en CPU.

<a id="e1"></a>
## E1 · Clarity-OMR frente a copisteria (5 dic 2026)

**Objetivo:** decidir si copisteria entra como segundo motor (D8).

**Qué se probó:**
- Clarity-OMR, la versión integrada en `server/clarity/`, a través del backend real (subida, sondeo y descarga).
- copisteria (commit `2be4a9d`), con sus detectores `copista-2m` y `copista-28m`, en un contenedor Docker propio (`python:3.12-slim`, PyTorch CPU).

**Método:**
1. La misma imagen a los tres.
2. Tiempo de pared de la conversión (en copisteria incluye arrancar el contenedor).
3. El MusicXML resultante se analiza con music21: compases, armadura, compás y notas.
4. Diff compás a compás entre motores.

**Resultados:**

| | Clarity-OMR | copista-2m | copista-28m |
|---|---|---|---|
| Tiempo (CPU) | 166 s | **10 s** | 28 s |
| Compases | 61 | 61 | 61 |
| Armadura | ✅ | ✅ | ✅ |
| Compás | ❌ 2/2 | ✅ 4/4 | ✅ 4/4 |
| Notas / silencios | 280 / 4 | 277 / 3 | 275 / 3 |
| Compases distintos de Clarity | — | 4 | 6 |
| Coordenadas por nota | ❌ (solo caja del pentagrama) | ✅ | ✅ |
| Confianza por símbolo | ❌ (interna, no se exporta) | ✅ | ✅ |

- **En los compases donde difieren**, copisteria se deja una nota (p. ej. compás 7: falta un do5 corchea) y el compás queda incompleto. Clarity acierta las notas pero lee el compás como 2/2.
- **Salida de copisteria:** `reading.json` da por cada símbolo su clase, la confianza (`p`, `det`), el pentagrama y el compás, la voz y el onset. Las cajas en píxeles están en el `.html` (`SYMS`, con el mismo índice) y en `changes`.

**Conclusiones:**
- Los dos motores tienen errores distintos y complementarios.
- copisteria es entre 6 y 16 veces más rápido y da lo necesario para resaltar notas dudosas y enlazar imagen y nota.
- Comprobar si cada compás suma lo que indica el compás detectaría automáticamente los fallos de copisteria (RF-38).

**Para repetirlo:** imagen en `server/uploads/` (el nombre del archivo es un UUID). copisteria: `docker run --rm -v <in>:/in -v <out>:/out copisteria-lab python -m copisteria.pipeline /in/dias.jpeg --out /out/2m --detector 2m`.

<a id="e2"></a>
## E2 · Verovio frente a OSMD para el editor (6 dic 2026)

**Objetivo:** elegir la librería de dibujo del editor (D3).

**Qué se probó:** Verovio 6.4.1 (WASM) y OpenSheetMusicDisplay 3.0.0. Una página de prueba con los dos lado a lado; después, Verovio dentro de la app como DOM component de Expo (SDK 58).

**Método:**
1. Cargar el MusicXML de Clarity de E1 (284 notas y silencios) y el de copista-2m.
2. Asignar un id propio a cada `<note>` y emparejar las notas dibujadas con las del XML.
3. Simular un clic real del ratón sobre una nota, subirla dos semitonos editando el XML y redibujar.
4. Medir con `performance.now()` en Chromium sin interfaz: en PC, y con un viewport de 390 px y la CPU ralentizada 4× (aprox. un Android de gama media).
5. Probar el componente final en la app web y en un móvil real con Expo Go.

**Resultados:**

| | Verovio 6.4.1 | OSMD 3.0.0 |
|---|---|---|
| Primer dibujo, PC | 263 ms | 285 ms |
| Primer dibujo, móvil simulado (CPU 4×) | **769 ms** | 1631 ms |
| Redibujar tras una edición, PC | 70–90 ms | 90–110 ms |
| Redibujar tras una edición, móvil simulado | ~735 ms | ~775 ms |
| Notas emparejadas con el XML | 284/284 (por orden) | 284/284 (por orden) |
| Conserva los ids del MusicXML | ❌ | ❌ |
| Tamaño comprimido | 2,4 MB (incluye WASM) | 0,39 MB |
| Licencia | LGPL-3.0 | BSD-3 |

- **Dentro de la app (web, SDK 58):** carga del WASM 176 ms, primer dibujo 216 ms, edición 62 ms.
- **En un móvil real (Expo Go, 6 dic):** carga del WASM 77 ms, primer dibujo 64 ms, edición 71 ms. Tiempo total desde que se abre la pantalla hasta ver la partitura: **~20 s la primera vez** y **~1 s después**. La diferencia es la descarga del bundle del componente DOM desde Metro por la Wi‑Fi (~15 MB en modo desarrollo, sin minificar, con el WASM en base64), que luego queda en caché. *Pendiente: medirlo en una build de producción, donde el bundle va dentro de la app.* Para hacer la espera llevadera, el editor muestra un indicador con la fase y los segundos, y la biblioteca lo precarga en segundo plano. La app escribe `[editor] abierto en … ms` en el log para poder medirlo. Se ve y se edita correctamente una vez corregido el bucle de recarga descrito en D3. *Pendiente: anotar el modelo del móvil.*

**Conclusiones:**
- Verovio arranca el doble de rápido en móvil y se lee mejor en pantalla estrecha.
- En el móvil real, Verovio dibuja y redibuja una página en menos de 100 ms, muy por debajo del objetivo (RNF-02). La simulación con la CPU ralentizada 4× (~0,7 s por edición) era muy pesimista. Redibujar solo la página visible pasa a ser una optimización para partituras largas o móviles lentos, no un requisito.
- Que ninguna conserve los ids obliga a tener un modelo propio de identificación de notas en el editor.

**Para repetirlo:** el componente es `screens/components/ScoreView.dom.js`; la página comparativa se puede rehacer con los dos paquetes de npm y el MusicXML de E1.

<a id="e3"></a>
## E3 · Primera prueba real de extremo a extremo con el móvil (6 dic 2026)

**Objetivo:** comprobar el flujo completo, del móvil al servidor, con copisteria integrado (D8) y el escáner de documentos (D7).

**Qué se probó:**
- App en development build (Android, SDK 58), botón «Escanear documento» (ML Kit Document Scanner).
- Servidor en Docker con `OMR_ENGINE=copisteria` y detector 2m, en CPU.

**Entrada:** *Cumbias*, partitura real plastificada, fotografiada en apaisado. Tiene brillos, un trozo de celo sobre el sistema 5 y anotaciones en rojo (casillas, D.S.). ~57 compases en 2/4, con repeticiones, casillas 1ª/2ª, segno/D.S. y tresillos. Imagen normalizada a 3500×2625 px.

**Resultados:**

| | Partitura | copisteria (2m) |
|---|---|---|
| Tiempo percibido en el móvil | — | mucho menor que Clarity (sin cronometrar) |
| Compases | ~57 | 61 (4 de más) |
| Compás | 2/4 impreso | ❌ no leyó la indicación impresa: lo deduce (2/4, confianza 0,65) y lo escribe oculto (`print-object="no"`); en MuseScore aparece como 2/2 |
| Armadura | 1 sostenido | ✅ |
| Repeticiones | 3 | 3 ✅ |
| Casillas | 1ª y 2ª | solo la 2ª |
| Tresillos | 4 | detecta algunos (`tuplet_3` ×2, `tupletNum` ×4) |
| Segno / D.S. | sí | segno detectado pero no escrito; D.S. no |
| Compases sin sentido | — | 3–4 en mitad de la partitura (según el usuario, al abrirla en MuseScore) |

- **Notas:** según el usuario, mayoritariamente correctas.
- **Confianza:** de los 15 símbolos con confianza < 0,6 en `reading.json`, 9 son barras de compás (`measure`, p = 0,00–0,20). Coinciden en número con los compases que sobran y sin sentido, y probablemente salen del celo y de las líneas rojas.

**Conclusiones:**
- El flujo móvil → servidor → MusicXML funciona con un motor rápido.
- Los errores se concentran en la estructura (indicación de compás, barras falsas, indicaciones de texto), no en las notas.
- Cuando el motor no lee el compás, el editor debería pedírselo al usuario en vez de aceptar uno deducido y oculto.
- **La confianza por símbolo señala los errores:** respalda RF-40 (resaltar lo dudoso en el editor) y una posible regla de limpieza (descartar barras con confianza muy baja), que habría que medir con E4.
- **Por compás (D9):** con el compás de cada símbolo, salen 13 compases dudosos de 61. Los compases 21–23 y 31–33 son, cada grupo, un único compás real partido por dos barras falsas (p = 0,0003–0,20). Las otras barras dudosas están en los compases 42 y 60. Los demás avisos son notas con p entre 0,51 y 0,75, y la casilla de repetición.
- **Relleno invisible (D11):**
  - Ningún compás «no cuadra» en duración, salvo el último (sobra ¼). copisteria completa cada compás hasta el compás que ha supuesto: escribe un `<forward>` o un silencio invisible donde no ha leído nada.
  - 17 de los 61 compases tienen relleno. Entre ellos están todos los de barras falsas (21–23 y 31–33, con 1–2 partes de relleno) y el 42 (1,75 partes). Los otros diez (6, 14, 17, 19, 25, 34, 40, 43, 48, 59) tienen entre ¼ y ¾ de parte: probablemente notas que no ha leído.
  - Al unir 21+22+23 y quitar el relleno, el compás resultante tiene 1,5 de 2 partes: se ve que aún falta media parte. El MusicXML unido se dibuja sin errores en Verovio.
  - El relleno es una señal de error más directa que la confianza: habría que medir con E4 cuántos de esos compases tienen de verdad notas que faltan.

## Pendientes
- **E4** · Precisión con el conjunto de prueba por motor (semana B y semana H). Método preparado; faltan el conjunto de prueba y los resultados (ver abajo).
- **E5** · A/B de captura: foto sin tratar, escáner de documentos y preprocesado OpenCV, por condición: plana, inclinada, poca luz, curvada (semana F–G).
- **E6** · Comparativa con otras herramientas (Aria/ScoreScanner, Audiveris…) (semana H).
- **E7** · Estudio con usuarios: tiempo de corrección y SUS (semana H).

<a id="e4"></a>
## E4 · Precisión de cada motor con el conjunto de prueba (método; resultados pendientes)

**Objetivo:** precisión de partida de cada motor (copisteria 2m y 28m, Clarity), para elegir el motor por defecto (D8) y como base de E5 y E6.

**Entrada:** el conjunto de prueba de `eval/dataset/`:
- **Cinco páginas** de obras de dominio público del corpus de music21: chelo de Beethoven (op. 18 n.º 1, 62 compases), violín de Mozart (K. 155, 42), coral de Bach (BWV 66.6, 10), Joplin (*Maple Leaf Rag*, 16) y Clara Schumann (*Polonesa* op. 1 n.º 1, 16, con tresillos).
  - Las genera `eval/build_pages.py` con MuseScore 4.6.5. La referencia es el MusicXML que exporta el propio MuseScore, así que coincide exactamente con lo impreso y no hay que transcribir nada.
  - Las referencias son independientes de los dos motores, así que no favorecen a ninguno.
- **Cada página en PDF limpio** y **fotos de las páginas impresas** en distintas condiciones (plana, inclinada, poca luz, curvada), con la cámara y con el escáner de documentos.
- **Limitación:** el grabado de MuseScore es más limpio y uniforme que el de las partituras reales de papel (fotocopias, ediciones antiguas). Para compensarlo, si da tiempo, se añaden partituras propias corregidas en el editor, anotando que pueden favorecer al motor del que se partió.

**Método** ([eval/README.md](../../eval/README.md)):
1. `eval/predict.py` convierte cada página dentro del contenedor del servidor, con la misma función que la app, y apunta el tiempo y los fallos.
2. `eval/evaluate.py` puntúa con las métricas de D5 (OMR-NED con musicdiff, F1 de notas, compases y tiempo) por motor, por condición y por tipo de error.

**Comprobación del montaje (6 dic):**
- Con una página idéntica a su referencia sale OMR-NED 0 y F1 1. Una página sin predicción cuenta como vacía (OMR-NED 0,996, F1 0).
- La salida de copisteria para Cumbias, comparada con su versión corregida en el editor, da OMR-NED 0,003 y F1 0,998 (la corrección fue pequeña).
- `predict.py` en el contenedor reproduce exactamente la conversión de la app: las mismas 240 notas y 61 compases (F1 1,0).
- Tarda 66 s por página con copista-2m: cada página arranca el proceso de copisteria y carga el modelo, igual que en la app.
- Pruebas de las métricas: 9 con pytest.

**Resultados:** pendientes del conjunto de prueba.
