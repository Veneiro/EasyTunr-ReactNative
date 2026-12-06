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
- **Estado:** pendiente.
- **Contexto:** las conversiones se ejecutan en hilos y su estado vive en memoria (`TaskRegistry`). Si el servidor se reinicia se pierde, y obliga a un único proceso de Gunicorn.
- **Alternativas:** persistir el estado en Mongo y seguir con hilos, o RQ + Redis (o Celery).
- **Inclinación:** estado en Mongo con un `ThreadPoolExecutor`. Resuelve el problema sin añadir otro servicio; RQ queda como mejora si hace falta escalar.

<a id="d5"></a>
## D5 · Métrica de precisión
- **Estado:** pendiente (semana B).
- **Propuesta:** F1 a nivel de nota (altura + duración) alineando por compás, y además **OMR-NED**, la métrica que publica copisteria, para que los números sean comparables con los suyos.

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
- **Consecuencia:** borrar una nota la convierte en silencio (como en MuseScore) para no descuadrar el compás. Quitar tiempo de verdad se hace borrando el silencio.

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
