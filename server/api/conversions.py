"""Subida de archivos y conversión a MusicXML en segundo plano.

Flujo: el cliente sube el archivo (202 + ``task_id``), la conversión corre en un
hilo y el cliente consulta ``/conversion_status/<task_id>`` hasta que termina.
"""

import functools
import threading
from datetime import UTC, datetime

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import jwt_required

from extensions import omr_engine, tasks
from omr import OMRError
from services import ConversionError
from services.audio_conversion import convert_audio_to_musicxml
from services.image_conversion import MAX_PAGES, convert_image_to_musicxml, is_allowed_file
from services.storage import remove_quietly, save_upload
from services.tasks import COMPLETED, FAILED, PROCESSING
from services.users import add_sheet, current_user_id, get_sheet_key

conversions_bp = Blueprint("conversions", __name__)


@conversions_bp.post("/upload/photo")
@jwt_required()
def upload_photo():
    """Una imagen, un PDF (de una o varias páginas) o varias imágenes (``photo`` repetido: las páginas en orden)."""
    photos = [photo for photo in request.files.getlist("photo") if photo.filename]
    if not photos:
        return jsonify({"message": "Falta el archivo de la partitura."}), 400
    if not all(is_allowed_file(photo.filename) for photo in photos):
        return jsonify({"message": "Formato no soportado. Sube una imagen (JPG, PNG) o un PDF."}), 400
    if len(photos) > 1 and any(photo.filename.lower().endswith(".pdf") for photo in photos):
        return jsonify({"message": "Sube un PDF o varias imágenes, pero no las dos cosas a la vez."}), 400
    if len(photos) > MAX_PAGES:
        return jsonify({"message": f"Como máximo se convierten {MAX_PAGES} páginas a la vez."}), 400

    conversions_folder = current_app.config["CONVERSIONS_FOLDER"]
    task_id = _start_conversion(
        uploads=photos,
        default_extension=".jpg",
        display_name=(request.form.get("name") or "").strip() or photos[0].filename,
        convert=functools.partial(
            convert_image_to_musicxml,
            conversions_folder=conversions_folder,
            engine=omr_engine,
            preprocess=current_app.config["OMR_PREPROCESS"],
        ),
        processing_message="Detectando pentagramas y transcribiendo notas (puede tardar unos minutos)...",
        reports_pages=True,
    )
    return jsonify({"task_id": task_id, "status": "pending", "message": "Conversión iniciada."}), 202


@conversions_bp.post("/upload/audio")
@jwt_required()
def upload_audio():
    audio = request.files.get("audio")
    if audio is None or not audio.filename:
        return jsonify({"message": "Falta el archivo de audio."}), 400

    conversions_folder = current_app.config["CONVERSIONS_FOLDER"]
    task_id = _start_conversion(
        uploads=[audio],
        default_extension=".wav",
        display_name=audio.filename,
        convert=functools.partial(convert_audio_to_musicxml, conversions_folder=conversions_folder),
        processing_message="Analizando la melodía...",
    )
    return jsonify({"task_id": task_id, "status": "pending", "message": "Conversión iniciada."}), 202


@conversions_bp.get("/conversion_status/<task_id>")
@jwt_required()
def get_conversion_status(task_id):
    task = tasks.get(task_id, current_user_id())
    if task is None:
        return jsonify({"message": "Tarea no encontrada."}), 404
    return jsonify({"task_id": task_id, **task}), 200


def _start_conversion(uploads, default_extension, display_name, convert, processing_message, reports_pages=False):
    """Guarda los archivos subidos, registra la tarea y lanza la conversión en un hilo.

    ``convert`` recibe la ruta del archivo o, si se subieron varios, la lista de
    rutas. Con ``reports_pages`` acepta además ``on_progress(hechas, total)`` y
    la tarea muestra por qué página va.
    """
    paths = [save_upload(upload, current_app.config["UPLOAD_FOLDER"], default_extension)[0] for upload in uploads]
    source_path = paths if len(paths) > 1 else paths[0]
    user_id = current_user_id()
    task_id = tasks.create(user_id, "Archivo recibido, en cola...")

    worker = threading.Thread(
        target=_run_conversion,
        # El hilo no hereda el contexto de la petición: se le pasa la app explícitamente.
        args=(current_app._get_current_object(), task_id, user_id, source_path, display_name, convert),
        kwargs={"processing_message": processing_message, "reports_pages": reports_pages},
        daemon=True,
    )
    worker.start()
    return task_id


def _run_conversion(app, task_id, user_id, source_path, display_name, convert, processing_message, reports_pages):
    """Cuerpo del hilo de conversión: ejecuta ``convert`` y guarda la partitura resultante."""

    def report_page(done, total):
        if total > 1:
            message = f"Página {done + 1} de {total}: {processing_message[0].lower()}{processing_message[1:]}"
            tasks.update(task_id, PROCESSING, message, progress={"done": done, "total": total})

    with app.app_context():
        tasks.update(task_id, PROCESSING, processing_message)
        try:
            sheet = convert(source_path, on_progress=report_page) if reports_pages else convert(source_path)
        except (ConversionError, OMRError) as error:
            app.logger.warning("Conversión %s fallida: %s", task_id, error)
            _remove_sources(source_path)
            tasks.update(task_id, FAILED, str(error))
            return
        except Exception:
            app.logger.exception("Error inesperado en la conversión %s", task_id)
            _remove_sources(source_path)
            tasks.update(task_id, FAILED, "Error inesperado durante la conversión.")
            return

        sheet.update(name=display_name, created_at=datetime.now(UTC))
        add_sheet(user_id, sheet)
        pages = len(sheet.get("pages") or [])
        tasks.update(
            task_id,
            COMPLETED,
            _completed_message(sheet.get("skipped_pages")),
            result=_completed_result(sheet),
            progress={"done": pages, "total": pages + len(sheet.get("skipped_pages") or [])} if pages else None,
        )


def _completed_result(sheet):
    """Resultado de una conversión terminada.

    ``sheet_key`` identifica la partitura nueva en la biblioteca, para que la app
    pueda abrirla directamente en el editor al terminar.
    """
    return {
        "sheet_key": get_sheet_key(sheet),
        "musicxml_url": f"/uploads/conversions/{sheet['musicxml']}",
        "skipped_pages": sheet.get("skipped_pages") or [],
    }


def _remove_sources(source_path):
    remove_quietly(*(source_path if isinstance(source_path, list) else [source_path]))


def _completed_message(skipped_pages):
    """Mensaje final; avisa de las páginas del PDF que el motor no pudo leer."""
    if not skipped_pages:
        return "Conversión completada."
    listed = ", ".join(map(str, skipped_pages))
    noun = "la página" if len(skipped_pages) == 1 else "las páginas"
    return f"Conversión completada, pero no se pudo leer {noun} {listed} (¿portada o página sin música?)."
