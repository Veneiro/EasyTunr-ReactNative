# Registro de decisiones

> Para los capítulos 3 (Metodología) y 5 (Diseño). Una entrada por decisión: contexto, alternativas, decisión, motivo y consecuencias. El resumen de una línea y el estado están en [TFG_PLANNING.md §3](../TFG_PLANNING.md#3-decisiones); aquí va el razonamiento completo.

<a id="d1"></a>
## D1 · Plataforma: Expo (React Native) para móvil y web
- **Fecha:** 5 dic 2026 · **Estado:** decidida.
- **Contexto:** el proyecto empezó con Expo. Con el tiempo la versión web había ganado peso y se planteó si seguía teniendo sentido o era mejor una web pura (React + Vite). El caso de uso central es el móvil: sacar el teléfono, hacer una foto a la partitura y convertirla.
- **Alternativas:**
  - Web pura (React + Vite): más sencilla de desarrollar, pero sin acceso a la cámara o al escáner de documentos del sistema y sin app instalable de verdad.
  - Apps nativas separadas: duplica el trabajo; inviable para una persona en 3 meses.
  - **Expo:** un solo código para Android, iOS y web, con acceso al hardware.
- **Decisión:** Expo.
- **Motivo:** el móvil es el eje central y Expo permite usar el escáner de documentos y la cámara sin abandonar la web. El editor se resuelve con un componente web compartido (D3).
- **Consecuencias:** para módulos nativos que no están en Expo Go (escáner, D7) hace falta una development build. Hay que mantener el SDK al día: el 6 dic se actualizó del 55 al 58 porque Expo Go solo admite la última versión.

<a id="d2"></a>
## D2 · Conversión de audio: fuera de alcance
- **Fecha:** 5 dic 2026 · **Estado:** decidida.
- **Contexto:** existe una conversión audio → MusicXML (pYIN, monofónica) de una fase anterior del proyecto.
- **Decisión:** se mantiene funcionando pero no se amplía; pasa a trabajo futuro.
- **Motivo:** la transcripción de audio es otro problema de investigación, y repartir el tiempo entre los dos dejaría ambos a medias. El valor del TFG está en foto → MusicXML → corrección.
- **Consecuencias:** al actualizar dependencias hay que mantenerla viva (el 6 dic se migró de `expo-av`, abandonado, a `expo-audio`).

<a id="d3"></a>
## D3 · Librería de dibujo del editor: Verovio
- **Fecha:** 6 dic 2026 · **Estado:** decidida, con pruebas en web y en un móvil real ([E2](experimentos.md#e2)).
- **Contexto:** el editor es un único componente web usado en la web y, dentro de la app, como *DOM component* de Expo (WebView). Hace falta una librería que dibuje MusicXML en el navegador y permita localizar la nota tocada.
- **Alternativas:**
  - **OSMD (OpenSheetMusicDisplay):** JavaScript puro, BSD-3, 0,39 MB comprimido. El reproductor es de pago.
  - **Verovio:** C++ compilado a WASM, LGPL-3.0, 2,4 MB comprimido. Referencia académica (MEI); da la temporización MIDI.
  - Escribir un motor propio: fuera de alcance.
- **Decisión:** Verovio.
- **Motivo (datos de E2):**
  - En móvil (CPU ralentizada 4×) el primer dibujo tarda 769 ms frente a 1631 ms de OSMD.
  - Se lee mejor en pantalla estrecha; con OSMD las notas quedan pequeñas para el dedo.
  - Ofrece temporización MIDI para reproducir y resaltar notas.
  - Redibujar tras una edición cuesta lo mismo con las dos.
- **Consecuencias:**
  - Ninguna de las dos conserva los ids de las notas del MusicXML. Se asignan ids propios y se emparejan las notas dibujadas con las del XML por compás, voz y orden.
  - **Fuente de verdad:** el DOM del MusicXML. Cada edición lo modifica y Verovio vuelve a dibujar.
  - En un móvil real, la primera apertura en desarrollo tarda ~20 s (descarga del bundle desde Metro) y ~1 s las siguientes. Hay que medirlo en producción, mostrar un indicador de carga y valorar precargar el WebView. Una vez cargado, una página se dibuja en 64 ms y se redibuja tras una edición en 71 ms. Con la CPU ralentizada 4× subía a ~0,7 s, así que redibujar solo la página visible queda como optimización para partituras largas.
  - El bundle crece ~2,4 MB. No importa en la app (va empaquetado) y en web se descarga una vez.
  - **Lección de la integración en nativo:** las funciones que se pasan como props al componente DOM llegan como funciones nuevas en cada render. Si se usan como dependencia de un efecto, el componente se recarga en bucle y pierde las ediciones. Solución: guardarlas en una ref.

<a id="d4"></a>
## D4 · Cola de tareas
- **Fecha:** 6 dic 2026 · **Estado:** decidida e implementada.
- **Contexto:** las conversiones se ejecutan en hilos y su estado vivía en memoria (`TaskRegistry`). Si el servidor se reiniciaba, el cliente recibía un 404 y no sabía qué había pasado.
- **Alternativas:** persistir el estado en Mongo y seguir con hilos, o RQ + Redis (o Celery).
- **Decisión:** estado en una colección `tasks` de Mongo, con la misma interfaz que antes (`create`, `update`, `get` con comprobación de dueño), progreso por página y caducidad con un índice TTL (7 días). Las conversiones siguen en hilos. Al arrancar, las tareas que estaban a medias se marcan como fallidas con el mensaje «El servidor se reinició durante la conversión. Vuelve a subir el archivo.».
- **Por qué no RQ/Celery:** añade un servicio (Redis) y un proceso trabajador para un problema que aquí no existe: el motor OMR ya convierte una página cada vez (ocupa la memoria o la GPU), así que repartir el trabajo entre varios procesos no lo acelera. Tampoco se añadió un `ThreadPoolExecutor`: el semáforo del motor ya hace de cola.
- **Por qué no reanudar las tareas interrumpidas:** el archivo subido sigue en disco y se podría volver a encolar, pero una página que tumba el proceso se repetiría en cada arranque. Se prefirió un fallo claro; reanudar queda como mejora.
- **Consecuencias:** sigue haciendo falta un único proceso de Gunicorn, porque marcar las tareas interrumpidas al arrancar supone que no hay otro proceso convirtiendo. El registro recibe la colección como función, así que se prueba con mongomock sin base de datos real ([server/tests/](../../server/tests/test_tasks.py)).

<a id="d5"></a>
## D5 · Métrica de precisión
- **Fecha:** 6 dic 2026 · **Estado:** decidida e implementada en [`eval/`](../../eval/README.md).
- **Decisión:** dos métricas complementarias y dos indicadores:
  - **OMR-NED**, calculada con musicdiff (MIT) y agregada sobre el conjunto como hace musicdiff (suma de ediciones / suma de símbolos). Es la métrica que publica copisteria y la de la bibliografía reciente de OMR, así que los números son comparables con los suyos. Además desglosa el error por tipo (nota, figura, compás entero…).
  - **F1 de notas**, de altura + duración y solo de altura, implementación propia. Las notas de las dos partituras se ordenan por inicio y altura (sin distinguir partes ni voces) y se alinean con la subsecuencia común más larga (LCS).
  - **Indicadores:** páginas con otro número de compases que la referencia, y tiempo por página.
- **Alternativas descartadas:**
  - **F1 alineando compás a compás** (la propuesta inicial): una barra falsa, el error más frecuente de copisteria (E3), descuadra todos los compases siguientes y hunde la métrica aunque las notas estén bien.
  - **TEDn:** pide una implementación propia del árbol de MusicXML, y OMR-NED ya cubre la comparación estructural.
- **Motivo del F1 propio:** OMR-NED mezcla todos los tipos de símbolo (notas, barras de unión, compases, armaduras). El F1 responde directamente a «qué parte de las notas ha acertado» y separa los errores de altura de los de ritmo.
- **Consecuencias:**
  - musicdiff necesita music21 10 y el servidor usa la 9, así que la puntuación se ejecuta en un entorno aparte. Las predicciones se generan dentro del contenedor del servidor con la misma función de conversión que la app (`predict.py`), así que se mide lo que obtiene el usuario.
  - Una página que el motor no puede leer cuenta como partitura vacía (OMR-NED ≈ 1), como en el banco de pruebas de copisteria.

<a id="d6"></a>
## D6 · Metodología
- **Estado:** pendiente de formalizar.
- **Propuesta:** Scrum adaptado a una persona, con sprints de una semana que coinciden con las semanas del planning, tablero en GitHub Projects y el registro de progreso del planning como diario de sprint.
- **Replanificación del 5 dic:** se documenta en la memoria como ejemplo de adaptación del plan (capítulo 3).

<a id="d7"></a>
## D7 · Captura en móvil: escáner de documentos del sistema
- **Estado:** pendiente de prueba.
- **Contexto:** la calidad de la foto condiciona la del OMR. Los escáneres del sistema (VisionKit en iOS, ML Kit Document Scanner en Android) recortan, enderezan y admiten varias páginas.
- **Propuesta:** usar un plugin (p. ej. `react-native-document-scanner-plugin`). Requiere development build, no funciona en Expo Go.
- **Plan B:** cámara normal y preprocesado con OpenCV en el servidor.

<a id="d8"></a>
## D8 · Motor OMR intercambiable: Clarity-OMR y copisteria
- **Fecha:** 5 dic 2026 · **Estado:** implementada el 6 dic ([E1](experimentos.md#e1), [E3](experimentos.md#e3)). Por defecto, copisteria con el detector 2m; se revisará con la comparativa de la semana H.
- **Contexto:** Clarity-OMR funciona pero es lento en CPU (166 s por página) y no da posiciones de las notas. copisteria (el motor bajo el escáner de la app Aria) es mucho más rápido y da caja y confianza por símbolo.
- **Decisión:** los dos motores detrás de una misma interfaz (patrón Strategy), elegibles por configuración.
- **Motivo:** en E1 tienen errores distintos: Clarity falla el compás, y copisteria se deja notas en algunos compases. Compararlos con métricas es en sí un resultado del TFG, y las coordenadas de copisteria permiten las funciones RF-39 y RF-40.
- **Implementación:** `server/omr/` con una interfaz `OMREngine` (`transcribe(ruta) → OMRResult` con el MusicXML y archivos extra opcionales), `ClarityEngine` y `CopisteriaEngine`. Se elige con `OMR_ENGINE`. Los dos se ejecutan como subprocesos, de uno en uno. Cada partitura guarda el motor que la generó y, con copisteria, el `reading.json`.
- **Consecuencias:**
  - copisteria exige Python ≥ 3.12, así que la imagen del servidor pasó de 3.11 a 3.12.
  - copisteria se instala en la imagen fijado a un commit, con sus pesos (~120 MB).
  - De los PDF, copisteria solo transcribe la primera página (unir páginas queda pendiente).
  - Ya no hay que copiar a mano pesos para el motor por defecto (los de Clarity siguen haciendo falta si se usa).

## D9 · Confianza del OMR por compás en el editor
- **Fecha:** 6 dic 2026 · **Estado:** implementada ([E3](experimentos.md#e3)).
- **Contexto:** copisteria da en `reading.json` la confianza de cada símbolo, pero no a qué compás del MusicXML pertenece. Sin eso no se puede señalar en el editor dónde mirar.
- **Alternativas:**
  1. Deducir el compás desde `reading.json` con las cajas de los símbolos: aproximado, y se rompe con los silencios de varios compases y con varios pentagramas.
  2. Emparejar cada símbolo con su nota del MusicXML: lo más preciso, pero copisteria no conserva ese vínculo al escribir.
  3. **Ejecutar copisteria con un script propio (`server/omr/copisteria_runner.py`) que reutiliza su lectura y exporta el compás de cada símbolo** (copisteria escribe un compás por par sistema-columna, y cada símbolo sabe su pentagrama y su barra).
- **Decisión:** la 3, con resaltado por compás.
- **Motivo:** es exacto (el MusicXML sale idéntico al de `copisteria.pipeline` y los 61 compases de E3 cuadran) y el compás es la unidad en la que el usuario corrige. Si las cuentas no cuadran (`aligned: false`), el editor no resalta nada en lugar de resaltar mal.
- **Implementación:**
  - El runner genera `confidence.json`: por compás, la confianza de su barra y la de sus símbolos.
  - El editor sombrea en naranja los compases con barra dudosa (p < 0,5: probablemente sobra y parte un compás en dos) y en amarillo los que tienen algún símbolo dudoso (p < 0,8). Al tocarlos explica por qué, y el botón ⚠ recorre los compases dudosos.
  - Si la indicación de compás no está impresa (copisteria la deduce y la escribe oculta), el editor pide confirmarla o corregirla.
- **Consecuencias:**
  - Depende de la API interna de copisteria (fijada a un commit en el Dockerfile): al actualizarlo hay que revisar el runner.
  - La confianza se refiere a los compases de la salida del OMR por su número: sirve para las versiones corregidas mientras no se añadan o borren compases.
  - Los umbrales (0,5 y 0,8) son provisionales y se ajustarán con E4.
  - El mismo `confidence.json` lleva la caja de cada compás en la página. Con eso, la imagen original junto al editor hace zoom al compás seleccionado (RF-39). Con un PDF, las cajas se refieren a la página que renderiza el motor, así que esa página se guarda (`.page.png`).

## D10 · Comandos de edición localizados por posición
- **Fecha:** 6 dic 2026 · **Estado:** implementada.
- **Contexto:** las primeras ediciones (cambiar la altura) solo tocaban una nota, y el comando guardaba una referencia a ella. Las nuevas tocan más:
  - las alteraciones escritas y las barras de unión dependen de las notas vecinas del compás;
  - una figura que no cabe en las divisiones obliga a reescribir las duraciones de toda la parte.

  Al deshacer una de estas ediciones se restaura el compás o la parte, y los nodos de dentro se sustituyen: las referencias guardadas en otros comandos dejarían de valer.
- **Decisión:** cada comando guarda la posición del elemento en el documento (índices desde la raíz) y lo busca cada vez que se ejecuta o se deshace. El ámbito del comando es el compás de la nota editada, o la parte cuando cambian las divisiones.
- **Motivo:** como el historial es lineal, al deshacer o rehacer un comando el documento está exactamente como cuando se creó, así que la posición es válida. Además es más barato que guardar la partitura entera en cada paso. Lo comprueba una prueba que mezcla ediciones de nota, compás y parte y deshace y rehace todo.
- **Consecuencia:** borrar una nota la convierte en silencio (como en MuseScore) para no descuadrar el compás. Quitar tiempo de verdad se hace con Ctrl+Supr (D12).

## D11 · Duración de los compases y relleno del OMR
- **Fecha:** 6 dic 2026 · **Estado:** implementada ([E3](experimentos.md#e3)).
- **Contexto:** RF-38 pedía avisar de los compases cuya duración no cuadra. Pero copisteria completa cada compás con un `<forward>` o un silencio invisible donde no ha leído nada, así que casi todos «cuadran», incluidos los partidos por barras falsas.
- **Decisión:**
  - Se avisa de los compases que no cuadran (salvo un primero o un último más corto: anacrusa y final).
  - También de los que solo cuadran gracias a ese relleno: «puede que falten notas».
  - «Unir con el siguiente» quita la barra y el relleno de los dos compases, para que la comprobación diga lo que falta de verdad.
  - El relleno solo se cuenta en compases de una voz: con varias, `<forward>` es normal.
- **Motivo:**
  - En E3 el relleno marca todos los compases con barras falsas y otros diez con notas probablemente perdidas.
  - Es independiente del motor: cualquier MusicXML con silencios invisibles o saltos se comprueba igual.
- **Consecuencias:**
  - Unir compases conserva los números de compás (hay huecos) para que la confianza del motor siga cuadrando.
  - El comando de unir guarda la partitura entera, porque toca todas las partes.
  - Si un compás ya dura lo que debe, su barra dudosa deja de avisarse: lo más probable es que fuera buena o que ya se haya corregido.

## D12 · Editor que funciona como MuseScore
- **Fecha:** 6 dic 2026 · **Estado:** implementada.
- **Contexto:**
  - El editor tenía atajos propios, parecidos a los de MuseScore pero no iguales (Mayús+↑ para la octava, J para unir compases, I para insertar).
  - Quien corrige partituras casi siempre conoce MuseScore. Obligarle a aprender otro manejo para unos retoques es justo lo que hay que evitar en un editor de corrección.
  - Se planteó usar como base el editor de Aria (https://github.com/hdi200/aria), que se basa en MuseScore.
- **Alternativas descartadas:**
  - **Integrar Aria o el motor de MuseScore:**
    - Aria es una app nativa (SwiftUI) sobre el motor C++/Qt 6 de MuseScore, sin versión web; el editor tiene que ser el mismo componente web en móvil y PC (D1).
    - Compilar ese motor a WebAssembly es un proyecto en sí mismo: webmscore lo hace solo para dibujar y exportar, sin edición.
    - Las dos son GPL v3, que obligaría a publicar la app con esa licencia.
    - Se perderían el modelo propio sobre el MusicXML y sus pruebas (D10, D11).
  - **Mantener los atajos propios:** más fáciles de implementar, pero obligan a aprender otro manejo.
- **Decisión:** se conserva el motor propio (DOM del MusicXML + Verovio) y se copia de MuseScore 4 la forma de trabajar:
  - **Atajos por defecto**, sacados del manual oficial (handbook.musescore.org):
    - **Modo y notas:** N y Esc para el modo escritura; A–G nota; Mayús+A–G añadir al acorde; Alt+2–9 intervalo; 0 silencio.
    - **Figura:** 1–7 (semifusa a redonda); «.» puntillo; Mayús+W/Q alargar o acortar.
    - **Alteraciones y ligadura:** `-` `=` `+` alteraciones; T ligadura; J enarmonía.
    - **Altura:** ↑↓ semitono; Ctrl+↑↓ octava; Alt+Mayús+↑↓ grado de la escala; Alt+↑↓ nota del acorde.
    - **Navegación:** ←→ elemento; Ctrl+←→ compás.
    - **Borrar y deshacer:** Supr (la nota pasa a silencio; un silencio no se borra); Ctrl+Supr (quita con su tiempo); Ctrl+I modo inserción; Ctrl+Z y Ctrl+Mayús+Z.
  - **Modo escritura de notas:** un cursor en un punto del tiempo de una voz. La nota se escribe con la figura elegida y sobrescribe lo que haya, deja en silencios lo que sobra del último elemento pisado y avanza el cursor. La octava es la más cercana a la nota anterior.
  - **Barra de herramientas:** en el orden de la de MuseScore (lápiz, figuras, puntillo, silencio, alteraciones, ligadura), con iconos en SVG porque los símbolos musicales de Unicode no salen en todas las fuentes de Android.
  - **Comprobaciones propias de un OMR** (confianza, duración, relleno, unir compases, imagen original), que MuseScore no tiene, encima de todo eso.
- **Diferencias deliberadas con MuseScore**, pensadas para corregir un OMR:
  - Cambiar la figura de una nota ya escrita (modo normal) no pisa ni rellena las notas de al lado. Si el OMR leyó mal una figura, el resto del compás suele estar bien, y la comprobación de duración (D11) dice si ya cuadra.
  - Una nota que no cabe en el compás se rechaza con un aviso, en vez de partirse con una ligadura hacia el siguiente.
  - El relleno invisible del OMR se sobrescribe como un silencio, y lo que sobra sigue siendo relleno: escribir ahí es justo como se añaden las notas que el OMR no leyó.
  - Sin selección de rangos por ahora (los tresillos llegaron con D20).
- **Consecuencias:**
  - La traducción de teclas a acciones está en un módulo sin interfaz (`editorKeys.js`), con una prueba que recoge la tabla de atajos.
  - El modo escritura está en `scoreInput.js`, separado del dibujo y probado con Jest.
  - Al alargar o acortar una voz se ajusta el `<backup>` que la sigue, para que las demás voces sigan empezando en su sitio.
  - En el móvil, sin teclado, el modo escritura muestra botones de nota (Do…Si) y de modo inserción.
  - **Barras de unión automáticas**, como en MuseScore: las corcheas y figuras menores se unen por partes del compás (de tres en tres en los compuestos), y los silencios cortan el grupo. Solo se rehacen los grupos con alguna nota sin barra, para no tocar lo que el OMR leyó bien.
  - **Corregir una figura gasta el relleno del OMR:** al alargar una nota se acorta el relleno invisible que tenga detrás en su voz. El hueco era la duración que faltaba por la figura mal leída, así que el compás vuelve a cuadrar en vez de pasarse.
  - **Un compás corregido deja de mostrar las dudas del motor** (barra y símbolos dudosos), porque se referían a lo que leyó el OMR. Un compás cuenta como corregido si su contenido ya no es el de la salida original del OMR, que `GET /sheets/<key>/score` devuelve junto a la versión guardada. Así no reaparecen al guardar y volver a abrir. Se compara una firma del contenido con las duraciones en negras, para que no cambie solo porque se multipliquen las divisiones; si se deja un compás como lo leyó el OMR, las dudas vuelven. La comprobación de duración se hace siempre sobre la versión actual.

## D13 · Partituras de varias páginas: transcribir por página y unir
- **Fecha:** 6 dic 2026 · **Estado:** decidida e implementada.
- **Contexto:** una partitura real ocupa varias páginas (PDF, o varias fotos del escáner). copisteria solo transcribe una página cada vez; Clarity acepta un PDF entero, pero sin decir por dónde va.
- **Alternativas:**
  - Pasar el PDF entero al motor (solo Clarity): sin progreso, y copisteria se quedaría en la primera página.
  - **Transcribir cada página por separado y unir los MusicXML en el servidor.**
- **Decisión:** la segunda, para los dos motores y también para varias fotos subidas a la vez. `services/score_merge.py` une las páginas:
  - las partes se emparejan por orden; si a una página le falta una parte, se rellena con compases de silencio de la duración de los de la primera parte, y si trae una nueva, se añade con silencios en los compases anteriores;
  - los compases se renumeran seguidos (la anacrusa conserva el 0);
  - la clave, la armadura y el compás que el motor escribe al principio de cada página se quitan si no cambian nada, para que no aparezcan como cambios; si cambian, se conservan;
  - la confianza por compás (D9) se une igual, con el índice de la página de cada compás, y el editor muestra la página del compás seleccionado.
- **Motivo:** el usuario ve el progreso («Página 2 de 5»), una página que el motor no puede leer (una portada, una página de texto) se salta en vez de tumbar la conversión, y no depende de qué motor esté configurado.
- **Consecuencias:** emparejar partes por orden falla si el motor lee un número distinto de pentagramas en una página (p. ej. un sistema con un pentagrama oculto); los compases de silencio lo dejan a la vista para corregirlo. Las ligaduras entre páginas no se unen. Probado con pytest y de extremo a extremo con copisteria (dos páginas: 32 s).

## D14 · Exportar a PDF y MIDI en el servidor con Verovio
- **Fecha:** 6 dic 2026 · **Estado:** decidida e implementada.
- **Contexto:** el usuario tiene que poder llevarse la partitura corregida: PDF para tocar, MIDI para escucharla y MusicXML para seguir en otro editor. En el móvil, además, hay que entregar el archivo a otra app.
- **Alternativas:**
  - Generarlo en el cliente con el Verovio del editor: el MIDI sí, pero el PDF dependería del diálogo de impresión del navegador (no existe dentro del WebView del móvil) y solo se podría exportar con el editor abierto.
  - music21 (ya está en el servidor) para MIDI y MuseScore por línea de comandos para PDF: MuseScore pesa cientos de MB en la imagen y maqueta distinto de lo que se ve en el editor.
  - **Verovio en el servidor** (paquete de Python, la misma versión de la librería que dibuja el editor, D3): MIDI directo y PDF a partir de su SVG con CairoSVG.
- **Decisión:** la tercera. `GET /sheets/<key>/export/<formato>` exporta la versión vigente al vuelo (no se guarda nada) con `services/score_export.py`: Verovio maqueta en A4 y dibuja cada página en SVG, CairoSVG la pasa a PDF y pypdfium2 junta las páginas. En web el archivo se descarga; en el móvil se guarda en la caché y se abre el menú de compartir (`expo-sharing`).
- **Motivo:** el PDF se parece a lo que el usuario ve al corregir, funciona igual en web y en el móvil y desde la biblioteca sin abrir el editor, y se prueba con pytest. Tarda ~0,5 s una página y ~1 s una partitura de piano de 25 compases.
- **Consecuencias:** la imagen necesita `libcairo2` y la fuente musical Leipzig instalada en el sistema: Verovio escribe con ella la figura de las indicaciones de tempo y solo la trae incrustada en CSS, que Cairo no lee (sin ella sale un cuadrado). Se exporta lo guardado: si el editor tiene cambios sin guardar, avisa antes. `expo-sharing` es un módulo nativo: hay que regenerar el development build.

<a id="d15"></a>
## D15 · Rediseño de la interfaz: sistema visual común y navegación adaptable
- **Fecha:** 7 dic 2026 · **Estado:** implementada (fases 1–3; detalle en [diseno-interfaz.md §11](diseno-interfaz.md#11-implementación-fases-13)).
- **Contexto:** la interfaz creció pantalla a pantalla. Usa la misma maqueta en el móvil y en el ordenador (un panel centrado sobre un degradado), navega con iconos sin texto en la cabecera, usa emojis como iconos, y algunos colores de estado no llegan al contraste mínimo (problemas detallados en [diseno-interfaz.md §1](diseno-interfaz.md#1-motivación)).
- **Alternativas:**
  - Retocar los estilos pantalla a pantalla: más rápido, pero no arregla la navegación ni el uso en pantalla ancha.
  - Adoptar a fondo una librería de componentes (react-native-paper, que ya está instalada, con Material 3): aspecto coherente pero genérico, y no resuelve la maqueta de escritorio.
  - **Sistema visual propio y ligero** (fichas de diseño en `theme.js` y una docena de componentes) con dos maquetas: barra inferior en el móvil y menú lateral en pantalla ancha.
- **Decisión:** la tercera. Se mantiene la paleta violeta del proyecto, más sobria (primario `#6D4AF0`, fondos casi blancos, sin degradados), con colores de estado accesibles. No se quita ninguna sección: Audio vuelve a la navegación principal aunque no se amplíe ([D2](#d2)), y la prueba del editor sigue disponible en desarrollo. Antes de implementar nada se dibujaron todas las pantallas (23, más el sistema visual) en [docs/diseno/](../diseno/README.md).
- **Motivo:** responde a cómo se usa la app (el móvil captura, el ordenador corrige, D1); contraste AA medido en todos los colores de texto; las fases de implementación son independientes, así que se puede parar en cualquiera (plan en [diseno-interfaz.md §8](diseno-interfaz.md#8-plan-de-implementación)).
- **Consecuencias:**
  - Dependencias nuevas: `@react-navigation/bottom-tabs`, `expo-font` y las fuentes (`@expo-google-fonts/inter`, `@expo-google-fonts/plus-jakarta-sans`). Sale `react-native-paper`.
  - Los iconos pasan a Material Design Icons *outline*, que ya estaban instalados.
  - El editor solo cambia de colores.
  - El menú lateral es la misma barra de pestañas colocada a la izquierda (`tabBarPosition: "left"`): una sola definición de rutas para el móvil y el ordenador.
  - El resultado de una conversión incluye `sheet_key`, para abrir la partitura nueva al terminar.
  - Las capturas de antes y después están en `docs/capturas/`.

<a id="d18"></a>
## D18 · Estado de revisión según los avisos, y avisos que se pueden ignorar
- **Fecha:** 7 dic 2026 · **Estado:** implementado (RF-42, RF-43).
- **Contexto:** la biblioteca marcaba como «Corregida» cualquier partitura con una versión guardada, aunque siguiera llena de errores, y como «Sin revisar» las que se habían abierto y estaban bien. Además, algunos avisos del editor son falsos positivos (una nota leída con poca confianza que está bien) y no había forma de quitarlos, así que una partitura correcta no podía quedar «limpia».
- **Alternativas:**
  - Calcular los avisos en el servidor: habría que portar a Python las comprobaciones de duración del editor (`measureLengthChecks`) y mantener dos copias.
  - Que el usuario marque a mano «corregida»: rápido, pero no dice nada de si quedan errores y no sirve para medir.
  - **Que el editor, que ya calcula los avisos, mande el estado** al abrir y al guardar.
- **Decisión:** la tercera. El servidor guarda en la partitura `review = { opened_at, updated_at, warnings, dismissed }` (`PUT /sheets/<key>/review` al abrir; también dentro de `PUT /sheets/<key>/musicxml` al guardar). Estados: sin abrir → «Sin revisar»; abierta con avisos → «En corrección · N avisos»; sin avisos (corregidos o ignorados) → «Corregida». Cada aviso tiene una clave estable `<compás>:<tipo>` (`length`, `bar`, `symbols`); ignorarlo es un comando más del historial (se deshace con Ctrl+Z) y se guarda con «Guardar». Si solo se han ignorado avisos, el servidor no crea una versión nueva.
- **Motivo:** una sola implementación de los avisos (la del editor, ya probada); el estado refleja lo que importa (quedan errores o no); y los avisos ignorados quedan registrados, lo que permite medir en la evaluación cuántos avisos eran falsos positivos.
- **Consecuencias:**
  - Una partitura que nunca se ha abierto no sabe cuántos avisos tiene: sale «Sin revisar» aunque no tenga ninguno. Al abrirla sin avisos pasa directamente a «Corregida».
  - Las corregidas antes de este cambio (con versiones pero sin `review`) salen «En corrección» hasta que se abren.
  - El número de compás identifica el aviso: los compases no se renumeran al unir, así que la clave sigue valiendo. Si un compás desaparece al unirlo, su aviso ignorado se descarta al guardar.
  - Exportar desde el editor guarda antes los cambios pendientes y avisa si quedan avisos.

<a id="d19"></a>
## D19 · Corregir lo que no son notas con paletas, sobre el mismo modelo
- **Fecha:** 7 dic 2026 · **Estado:** implementado (RF-44).
- **Contexto:** el editor solo cambiaba notas y figuras. Los errores del OMR en dinámicas, reguladores, barras, repeticiones, casillas, claves, armaduras o compases de más o de menos no se podían arreglar sin salir a MuseScore. Aria lo resuelve porque lleva el motor de MuseScore entero, que aquí se descartó (D12).
- **Alternativas:** integrar un editor completo (MuseScore/Aria: nativo y GPL v3, D12); editar el MusicXML como texto (inviable para el usuario); **ampliar el modelo propio** con las marcas que más falla un OMR y mostrarlas en paletas como las de MuseScore 4.
- **Decisión:** la tercera. `scoreMarks.js` modifica el DOM del MusicXML (sin dibujo, con pruebas) y cada cambio es un comando del historial, igual que las notas. Las paletas (`EditorPalettes.js`, F9) agrupan dinámicas, articulaciones y ligaduras, barras, casillas y saltos, claves, armaduras, compás y compases enteros, con los atajos de MuseScore (S, Mayús+S, <, >, Insert, Ctrl+Supr). Arriba, «En la selección» lista las marcas de la nota y del compás seleccionados para quitarlas, invertir un regulador o alargarlo; tocar una dinámica o un texto en la partitura la selecciona.
- **Motivo:** cubre los errores típicos del OMR con un modelo que ya estaba probado y sin depender de Verovio para editar (solo dibuja). Para clave y armadura se añade algo que MuseScore no tiene, porque en un OMR el error típico es otro: **releer las notas**. Si el OMR leyó mal la clave o la armadura, las notas están bien colocadas en el pentagrama pero sus alturas son falsas; releer conserva la posición (y las alteraciones escritas) y recalcula las alturas.
- **Consecuencias:**
  - Los compases insertados no renumeran los demás (la confianza del OMR va por número): se llaman «12a», «12b».
  - Tocar las marcas de un compás cambia su firma, así que cuenta como corregido y deja de mostrar las dudas del motor (`fullSignatures`).
  - Fuera por ahora: tresillos, voces nuevas, letra, texto libre y reguladores que no empiezan al principio de un compás (se alargan compás a compás). *(Tresillos y texto libre, en D20.)*

## D20 · Agrupaciones de notas: grupos irregulares, barras y adornos
- **Fecha:** 7 dic 2026 · **Estado:** implementado (RF-45, RF-46).
- **Contexto:** los tresillos son de los errores más frecuentes del OMR (experimento de *Cumbias*: detecta algunos y otros no). Sin tresillo, tres corcheas duran una parte y media en vez de una y el compás «se pasa»; con un tresillo que no existe, falta tiempo. El editor no los podía crear ni quitar, ni cambiar las barras de unión, ni añadir adornos, texto, tempo o copiar compases.
- **Alternativas:** solo la operación de MuseScore (Ctrl+3 parte una nota en un tresillo de silencios, y hay que reescribir las notas); **también agrupar las notas que ya están**, que es lo que necesita quien corrige un OMR (las alturas están bien, solo falta la proporción).
- **Decisión:** las dos, y las dos para quitarlo: **fundir** el grupo en una figura (como borrar en MuseScore) o **separarlo** (las notas se quedan con su duración normal). En MusicXML cada miembro lleva su duración real, su figura, `<time-modification>` y el corchete en `<tuplet>` (principio y fin); si la duración no es entera con las divisiones actuales, se multiplican las de toda la parte (el comando guarda la parte). Se escribe dentro de un grupo nota a nota, con su figura. Las barras de unión siguen el modelo de MuseScore (automática, empezar, unir, sin barra).
- **Motivo:** «Agrupar 3 notas» arregla de un toque el compás que se pasa, sin reescribir nada, y el aviso desaparece porque la duración cuadra. Además, Ctrl+2–9 y la escritura dentro del grupo mantienen la costumbre de MuseScore (D12).
- **Consecuencias:**
  - La marca «sin barra» es un atributo interno (`nobeam`) que no se guarda en el MusicXML: al reabrir, una edición en ese compás puede volver a unir la nota.
  - En Chrome, Ctrl+1–8 cambian de pestaña y no se pueden capturar: los grupos están también en las paletas.
  - Copiar y pegar es por compás entero (no hay selección de rangos).
  - Fuera por ahora: grupos anidados, voces nuevas y letra.

<a id="d21"></a>
## D21 · Preprocesado de fotos con OpenCV, en pasos que solo actúan si hace falta
- **Fecha:** 24 dic 2026 · **Estado:** implementado (RF-15), apagado por defecto hasta tener los resultados de E5.
- **Contexto:** el escáner del móvil (D7) ya entrega la hoja recortada y de frente, pero las fotos de la galería o subidas desde la web llegan con mesa, perspectiva, inclinación y sombras. Los motores OMR se entrenaron con escaneos.
- **Alternativas:** aplicar siempre el mismo tratamiento (binarizar incluido), que puede estropear una imagen buena; un modelo que enderece hojas curvadas, otra dependencia pesada; **tres pasos clásicos independientes, cada uno con su comprobación**.
- **Decisión:** la tercera, en `services/image_preprocess.py`: recortar la hoja y corregir la perspectiva, enderezar según la inclinación de los pentagramas (Hough) e igualar la luz dividiendo por el fondo del papel. Una imagen que ya está bien sale idéntica. Se activa con `OMR_PREPROCESS` en el servidor y con `--preprocess` en `eval/predict.py`, para el A/B.
- **Motivo:** recortar de más es peor que no recortar. En la primera versión, una sombra lateral se tomaba por el borde de la hoja y el recorte se llevaba las claves. Ahora se prueban varios umbrales y solo se acepta un cuadrilátero con un salto de brillo real en sus cuatro lados y con las esquinas dentro de la foto.
- **Consecuencias:**
  - Se guarda la imagen corregida y no la foto original, porque las cajas de los compases que da el motor se refieren a ella. Los pasos aplicados quedan en `<base>.omr.json` (`preprocessing`).
  - La tinta muy desvaída también se aclara al igualar la luz: es lo primero que hay que mirar en E5.
  - No corrige hojas curvadas ni giros de 90°, y los PDF no se tocan.

<a id="d16"></a>
## D16 · Papelera con borrado lógico
- **Fecha:** 7 dic 2026 · **Estado:** propuesta (RF-24); se implementa si da tiempo.
- **Contexto:** hoy `DELETE /sheets/<key>` quita la partitura y borra sus archivos en el acto, sin vuelta atrás, y las versiones corregidas cuestan trabajo.
- **Alternativas:** mover los archivos a una carpeta de papelera; **marcar la partitura con `deleted_at`** sin mover nada.
- **Decisión propuesta:** marcar con `deleted_at`. La purga a los 30 días se hace al listar y al arrancar el servidor, porque el índice TTL de Mongo (el que caduca las tareas, D4) solo elimina documentos enteros y las partituras están embebidas en el usuario.
- **Motivo:** es el cambio más pequeño: no se tocan los archivos ni las rutas de descarga, y restaurar es quitar un campo. Detalle de la API en [diseno-interfaz.md §6.1](diseno-interfaz.md#61-papelera-rf-24--coste-bajo-1-día).
- **Consecuencias:** el disco no se libera hasta la purga. Todas las rutas de una partitura deben ignorar las borradas (un único punto: `_find_sheet_by_key`).

<a id="d17"></a>
## D17 · Entrar en la web con el móvil mediante un código QR
- **Fecha:** 7 dic 2026 · **Estado:** propuesta (RF-04, RF-05); se implementa si da tiempo.
- **Contexto:** la cuenta se abre en el móvil, que es el dispositivo principal; en el ordenador hay que volver a escribir la contraseña. Los bocetos plantearon primero «vincular» el móvil y el ordenador, pero con la misma cuenta lo escaneado ya aparece en la biblioteca web, así que vincular no aportaba nada.
- **Alternativas:** un enlace mágico por correo (no hay envío de correo en el proyecto); **QR al estilo de WhatsApp Web**: la web sin sesión enseña un código, el móvil con sesión lo aprueba.
- **Decisión propuesta:** QR de un solo uso que caduca a los 2 minutos, guardado en Mongo con índice TTL como las tareas. La web consulta su estado (el mismo *polling* que las conversiones) y recibe el token cuando el móvil confirma. Para poder listar y cerrar sesiones se registra cada sesión y se añade `token_in_blocklist_loader`, que hoy no existe.
- **Motivo:** no necesita servicios externos ni tocar la arquitectura; mejora además la seguridad (hoy un token no se puede revocar). Riesgo conocido: *QRLjacking*, mitigado con confirmación explícita en el móvil enseñando qué navegador pide acceso, caducidad corta y límite de intentos. Detalle en [diseno-interfaz.md §6.2](diseno-interfaz.md#62-entrar-en-el-ordenador-con-el-móvil-rf-04-y-sesiones-abiertas-rf-05--coste-medio-23-días).
- **Consecuencias:** `expo-camera` para leer el QR (development build, que ya hace falta por D7) y `qrcode` en la web.
