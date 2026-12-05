"""Subida de archivos y conversión a MusicXML en segundo plano.

Flujo: el cliente sube el archivo (202 + ``task_id``), la conversión corre en un
hilo y el cliente consulta ``/conversion_status/<task_id>`` hasta que termina.
"""

import functools
import threading
from datetime import UTC, datetime

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import jwt_required

from extensions import omr_pipeline, tasks
from omr import OMRError
from services import ConversionError
from services.audio_conversion import convert_audio_to_musicxml
from services.image_conversion import convert_image_to_musicxml, is_allowed_file
from services.storage import remove_quietly, save_upload
from services.tasks import COMPLETED, FAILED, PROCESSING
from services.users import add_sheet, current_user_id

conversions_bp = Blueprint("conversions", __name__)


@conversions_bp.post("/upload/photo")
@jwt_required()
def upload_photo():
    photo = request.files.get("photo")
    if photo is None or not photo.filename:
        return jsonify({"message": "Falta el archivo de la partitura."}), 400
    if not is_allowed_file(photo.filename):
        return jsonify({"message": "Formato no soportado. Sube una imagen (JPG, PNG) o un PDF."}), 400

    conversions_folder = current_app.config["CONVERSIONS_FOLDER"]
    task_id = _start_conversion(
        upload=photo,
        default_extension=".jpg",
        display_name=(request.form.get("name") or "").strip() or photo.filename,
        convert=functools.partial(
            convert_image_to_musicxml, conversions_folder=conversions_folder, pipeline=omr_pipeline
        ),
        processing_message="Detectando pentagramas y transcribiendo notas (puede tardar unos minutos)...",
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
        upload=audio,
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


def _start_conversion(upload, default_extension, display_name, convert, processing_message):
    """Guarda el archivo subido, registra la tarea y lanza la conversión en un hilo."""
    source_path, _ = save_upload(upload, current_app.config["UPLOAD_FOLDER"], default_extension)
    user_id = current_user_id()
    task_id = tasks.create(user_id, "Archivo recibido, en cola...")

    worker = threading.Thread(
        target=_run_conversion,
        # El hilo no hereda el contexto de la petición: se le pasa la app explícitamente.
        args=(current_app._get_current_object(), task_id, user_id, source_path, display_name, convert),
        kwargs={"processing_message": processing_message},
        daemon=True,
    )
    worker.start()
    return task_id


def _run_conversion(app, task_id, user_id, source_path, display_name, convert, processing_message):
    """Cuerpo del hilo de conversión: ejecuta ``convert`` y guarda la partitura resultante."""
    with app.app_context():
        tasks.update(task_id, PROCESSING, processing_message)
        try:
            sheet = convert(source_path)
        except (ConversionError, OMRError) as error:
            app.logger.warning("Conversión %s fallida: %s", task_id, error)
            remove_quietly(source_path)
            tasks.update(task_id, FAILED, str(error))
            return
        except Exception:
            app.logger.exception("Error inesperado en la conversión %s", task_id)
            remove_quietly(source_path)
            tasks.update(task_id, FAILED, "Error inesperado durante la conversión.")
            return

        sheet.update(name=display_name, created_at=datetime.now(UTC))
        add_sheet(user_id, sheet)
        tasks.update(
            task_id,
            COMPLETED,
            "Conversión completada.",
            result={"musicxml_url": f"/uploads/conversions/{sheet['musicxml']}"},
        )
