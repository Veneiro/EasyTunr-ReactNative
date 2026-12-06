# EasyTunr Server

Backend Flask: autenticación JWT, conversión de partituras (imagen/PDF y audio) a MusicXML y biblioteca de
partituras en MongoDB. La estructura del código está descrita en
[docs/PROJECT_STRUCTURE.md](../docs/PROJECT_STRUCTURE.md).

## Motores OMR

- **copisteria** (por defecto): la imagen Docker lo instala con sus pesos al construirse. Fuera de Docker hay que
  instalarlo a mano (ver [docs/CONVERSIONS.md](../docs/CONVERSIONS.md)).
- **Clarity-OMR** (`OMR_ENGINE=clarity`): el código está en `server/clarity/`, pero los pesos no se versionan.
  Copia `yolo.pt` y `model.safetensors` a `server/clarity/` (o descárgalos de HuggingFace `clquwu/Clarity-OMR`).

## Opción 1: Docker en WSL (recomendada)

Desde la raíz del repo, en Ubuntu (WSL):

```bash
bash ./wsl-up.sh            # levanta MongoDB + backend (usa la GPU si Docker la ve)
bash ./wsl-up.sh --build    # si cambiaste requirements.txt o el Dockerfile
bash ./wsl-logs.sh          # logs del backend
bash ./wsl-down.sh          # parar
```

- API: http://localhost:5000
- Swagger UI: http://localhost:5000/docs

Con Docker no hace falta `server/.env`: `docker-compose.yml` define las variables (en desarrollo usa un
`JWT_SECRET_KEY` de prueba; en producción hay que exportar uno real). El código de `server/` se monta en el
contenedor, así que basta con reiniciarlo para ver los cambios.

## Opción 2: local sin Docker

Requiere MongoDB en local y Python 3.10–3.12.

```bash
cd server
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # rellena JWT_SECRET_KEY
python server.py
```

## Variables de entorno

Ver [`.env.example`](.env.example). Obligatorias: `MONGO_URI` y `JWT_SECRET_KEY` (≥ 32 caracteres). Las de
los motores OMR (`OMR_*`) están explicadas en [docs/CONVERSIONS.md](../docs/CONVERSIONS.md).

## Endpoints

La referencia completa está en Swagger (`/docs`). Resumen:

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/health` | Estado del servicio |
| POST | `/register` · `/login` | Registro e inicio de sesión (devuelve el JWT) |
| GET | `/user` | Email del usuario autenticado |
| POST | `/auth/refresh` | Renovar el token |
| POST | `/upload/photo` · `/upload/audio` | Iniciar una conversión (202 + `task_id`) |
| GET | `/conversion_status/<task_id>` | Estado de la conversión |
| GET | `/sheets` | Partituras del usuario |
| PATCH | `/sheets/reorder` | Reordenar partituras |
| DELETE | `/sheets/<sheet_key>` | Eliminar una partitura y sus archivos |
| GET | `/sheets/<sheet_key>/score` | MusicXML vigente (última versión corregida o salida del OMR) y, si hay versiones, la salida original del OMR |
| PUT | `/sheets/<sheet_key>/musicxml` | Guardar el MusicXML corregido como versión nueva (no pisa la del OMR) |
| GET | `/uploads/sheets/<file>` · `/uploads/conversions/<file>` | Descargar original o MusicXML |

Todas salvo `/health`, `/docs`, `/register` y `/login` requieren `Authorization: Bearer <token>`. Los errores
se devuelven como `{"message": "..."}`.

## Calidad de código

```bash
pip install ruff
ruff check .       # linter (PEP 8, imports, bugs frecuentes)
ruff format .      # formateador
```
