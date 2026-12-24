# Conversiones a MusicXML

Las dos conversiones son **asíncronas**: la subida responde enseguida con un `task_id` (HTTP 202), la conversión
corre en un hilo del servidor y el cliente consulta `GET /conversion_status/<task_id>` cada 3 s hasta que el estado
es `completed` o `failed`.

```
Cliente                      api/conversions.py                services/*_conversion.py
  │  POST /upload/photo  ──▶  guarda en uploads/ (UUID)
  │  ◀── 202 {task_id}        crea la tarea (services/tasks.py)
  │                           lanza un hilo ─────────────────▶ convierte → uploads/conversions/
  │  GET /conversion_status                                     │
  │  ◀── processing / completed / failed  ◀── añade la partitura a users.sheets (MongoDB)
```

## Imagen o PDF → MusicXML (motores OMR)

`POST /upload/photo` (multipart: `photo` y `name` opcional) → `services/image_conversion.py`:

1. Formatos admitidos: JPG, PNG, WEBP, BMP, TIFF y PDF. Se puede mandar una imagen, un PDF (de una o varias
   páginas) o varias imágenes (`photo` repetido, las páginas en orden: así sube la app un escaneo de varias páginas, varias fotos seguidas con la cámara o varias imágenes de la galería o de la web). Como máximo 20 páginas.
2. Las imágenes se **normalizan a PNG**: se aplica la rotación EXIF de las fotos de móvil y se limita el lado
   mayor a 3500 px (~300 DPI de un A4, la resolución con la que se entrenaron los modelos). Los PDF se renderizan
   a PNG página a página (300 ppp, con el mismo límite).
3. El motor configurado con `OMR_ENGINE` (`server/omr/`, patrón Strategy) transcribe la imagen como subproceso:
   - **copisteria** (por defecto): un YOLO pequeño detecta los símbolos y un modelo de evidencias los ordena en
     compases y voces. Se ejecuta con `server/omr/copisteria_runner.py`, que genera el MusicXML, un `reading.json`
     con la clase y la confianza de cada símbolo, y un `confidence.json` con la confianza por compás del MusicXML
     (la que usa el editor para sombrear los compases dudosos). ~10 s por página en CPU (detector 2m).
   - **Clarity-OMR**: YOLO detecta cada pentagrama (stage A) y un encoder DaViT + decoder lo transcribe (stage B).
     No da posiciones ni confianza por nota. ~3 min por página en CPU.
4. El MusicXML se guarda en `uploads/conversions/<uuid>.musicxml|.mxl` (plano o comprimido, se detecta por la
   cabecera ZIP), junto con `<uuid>.omr.json` (metadatos: motor, origen, fecha) y, con copisteria,
   `<uuid>.reading.json`, `<uuid>.confidence.json` (con la caja de cada compás). La partitura guarda en Mongo qué
   motor la generó (`engine`).
   - **Varias páginas** (PDF o varias fotos): el motor transcribe cada página por separado, la tarea informa de por
     cuál va (`progress: {done, total}` y «Página 2 de 5…») y `services/score_merge.py` une los MusicXML: partes
     por orden, compases renumerados, sin repetir clave/armadura/compás al principio de cada página, y compases de
     silencio en las partes que falten. La confianza de copisteria se une igual, con la página de cada compás
     (`page`) y el tamaño de cada una (`pages`). Las imágenes de las páginas se guardan como `<uuid>.p<n>.png`
     para verlas junto al editor. Si el motor no puede leer una página (una portada), se salta y el mensaje final
     lo dice (`skipped_pages`); si no puede con ninguna, la conversión falla.
   Las correcciones del editor se guardan como versiones nuevas (`<uuid>.v<n>.musicxml`) sin tocar la salida del
   OMR.
5. **La imagen o PDF original se conserva** en `uploads/` para mostrarla en la biblioteca (y, más adelante, junto
   al editor). Se borra al eliminar la partitura o si la conversión falla.

Configuración (`server/.env` o variables de entorno):

| Variable | Por defecto | Descripción |
|----------|-------------|-------------|
| `OMR_ENGINE` | `copisteria` | Motor: `copisteria` o `clarity` |
| `OMR_COPISTERIA_DETECTOR` | `2m` | Detector de copisteria: `2m` (más rápido) o `28m` |
| `OMR_COPISTERIA_REPO_PATH` | `/opt/copisteria` | Carpeta de copisteria (repo con `models/` y pesos) |
| `OMR_COPISTERIA_PYTHON` | Python del servidor | Intérprete con copisteria instalado |
| `OMR_CLARITY_REPO_PATH` | `server/clarity` | Carpeta del repo de Clarity-OMR |
| `OMR_CLARITY_PYTHON` | Python del servidor | Intérprete con las dependencias de Clarity |
| `OMR_DEVICE` | `auto` | `cpu`, `cuda` o `auto` (usa la GPU si torch la detecta) |
| `OMR_CLARITY_FAST` | `true` | Beam 2 en vez de 5: más rápido en CPU, algo menos preciso |
| `OMR_TIMEOUT_SECONDS` | `1200` | Tiempo máximo por partitura |

Notas:

- Solo se procesa **una partitura a la vez**, sea cual sea el motor (los modelos ocupan bastante memoria).
- copisteria y sus pesos se instalan en la imagen Docker (`/opt/copisteria`, versión fijada en el `Dockerfile`).
  Fuera de Docker: descargar el repo, `pip install -e .` (Python ≥ 3.12), bajar los pesos con
  `hf download kobimusic/copista-2m --include "*.pt" --local-dir models` (y `copista-28m`), y apuntar
  `OMR_COPISTERIA_REPO_PATH` a esa carpeta.
- Los pesos de Clarity (`yolo.pt`, `model.safetensors`) no están en git: hay que copiarlos a `server/clarity/`.
- Funciona mejor con partituras impresas, de frente, bien iluminadas y sin sombras.

## Audio → MusicXML (librosa pYIN)

> Fuera del alcance principal del TFG: se mantiene funcional, pero no se amplía.

`POST /upload/audio` (multipart: `audio`) → `services/audio_conversion.py`:

1. `librosa.load` a 22050 Hz mono (m4a/mp3 necesitan ffmpeg, incluido en el Dockerfile).
2. `librosa.pyin` estima la frecuencia fundamental frame a frame (rango C2–C7).
3. Cada frame se redondea al semitono MIDI más cercano; los frames iguales consecutivos se agrupan en notas y los
   fragmentos de menos de 80 ms se fusionan con la nota anterior.
4. Las duraciones se cuantizan a semicorcheas a 120 BPM y se escriben con music21.

Solo es fiable con melodías **monofónicas** (voz, silbido o un instrumento solo).

## Probar a mano con curl

```bash
TOKEN=$(curl -s -X POST http://localhost:5000/login -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"123456"}' | python -c "import sys,json;print(json.load(sys.stdin)['token'])")

curl -X POST http://localhost:5000/upload/photo -H "Authorization: Bearer $TOKEN" -F "photo=@partitura.png"
# -> {"task_id": "...", "status": "pending"}

curl http://localhost:5000/conversion_status/<task_id> -H "Authorization: Bearer $TOKEN"
# -> {"status": "completed", "result": {"musicxml_url": "/uploads/conversions/<uuid>.musicxml"}}

curl -o resultado.musicxml http://localhost:5000/uploads/conversions/<uuid>.musicxml -H "Authorization: Bearer $TOKEN"
```

El `.musicxml` se puede abrir en MuseScore, Finale o Sibelius.
