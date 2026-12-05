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

## Imagen o PDF → MusicXML (Clarity-OMR)

`POST /upload/photo` (multipart: `photo` y `name` opcional) → `services/image_conversion.py`:

1. Formatos admitidos: JPG, PNG, WEBP, BMP, TIFF y PDF.
2. Las imágenes se **normalizan a PNG**: se aplica la rotación EXIF de las fotos de móvil y se limita el lado
   mayor a 3500 px (~300 DPI de un A4, la resolución con la que se entrenó Clarity). Los PDF se pasan tal cual
   porque Clarity los renderiza.
3. `OMRPipeline.transcribe()` (`server/omr/pipeline.py`) ejecuta `server/clarity/omr.py` como subproceso:
   - Stage A: YOLO detecta cada pentagrama.
   - Stage B: un encoder DaViT + decoder transcribe cada pentagrama.
   - El resultado se ensambla en MusicXML (plano o comprimido `.mxl`, se detecta por la cabecera ZIP).
4. El MusicXML se guarda en `uploads/conversions/<uuid>.musicxml|.mxl`, junto con `<uuid>.omr.json` (metadatos).
5. **La imagen o PDF original se conserva** en `uploads/` para mostrarla en la biblioteca (y, más adelante, junto
   al editor). Se borra al eliminar la partitura o si la conversión falla.

Configuración (`server/.env` o variables de entorno):

| Variable | Por defecto | Descripción |
|----------|-------------|-------------|
| `OMR_CLARITY_REPO_PATH` | `server/clarity` | Carpeta del repo de Clarity-OMR |
| `OMR_CLARITY_PYTHON` | Python del servidor | Intérprete con las dependencias de Clarity |
| `OMR_DEVICE` | `auto` | `cpu`, `cuda` o `auto` (usa la GPU si torch la detecta) |
| `OMR_CLARITY_FAST` | `true` | Beam 2 en vez de 5: más rápido en CPU, algo menos preciso |
| `OMR_TIMEOUT_SECONDS` | `1200` | Tiempo máximo por partitura |

Notas:

- Solo se procesa **una partitura a la vez** (el modelo ocupa ~1 GB de memoria).
- Los pesos (`yolo.pt`, `model.safetensors`) no están en git: hay que copiarlos a `server/clarity/`.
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
