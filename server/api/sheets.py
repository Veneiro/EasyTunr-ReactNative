"""Biblioteca de partituras del usuario: listar, reordenar, borrar, editar, exportar y descargar archivos."""

import io
import os

from flask import Blueprint, abort, current_app, jsonify, request, send_file, send_from_directory
from flask_jwt_extended import jwt_required

from services.score_export import EXPORT_FORMATS, export_score
from services.scores import (
    ScoreError,
    current_musicxml_file,
    current_version,
    read_confidence,
    read_musicxml,
    save_version,
    update_review,
    version_files,
)
from services.storage import remove_quietly
from services.users import get_current_user, get_sheet_key, replace_sheets, serialize_sheet

sheets_bp = Blueprint("sheets", __name__)

# Campos de una partitura con archivos en conversions/ (las versiones corregidas van aparte).
CONVERSION_FILE_FIELDS = ("omr", "musicxml", "reading", "confidence", "page")

MUSICXML_MIMETYPES = {
    ".mxl": "application/vnd.recordare.musicxml",
    ".musicxml": "application/vnd.recordare.musicxml+xml",
    ".xml": "application/vnd.recordare.musicxml+xml",
    ".json": "application/json",
}


@sheets_bp.get("/sheets")
@jwt_required()
def list_sheets():
    user = get_current_user()
    return jsonify({"sheets": [serialize_sheet(sheet) for sheet in user.get("sheets", [])]}), 200


@sheets_bp.patch("/sheets/reorder")
@jwt_required()
def reorder_sheets():
    """Reordena según ``sheet_keys``; las partituras no incluidas se quedan al final."""
    user = get_current_user()
    ordered_keys = (request.get_json(silent=True) or {}).get("sheet_keys")
    if not isinstance(ordered_keys, list):
        return jsonify({"message": "sheet_keys debe ser una lista."}), 400

    sheets = user.get("sheets", [])
    position = {str(key): index for index, key in reversed(list(enumerate(ordered_keys)))}
    # sorted es estable: las no incluidas conservan su orden relativo detrás de las demás.
    reordered = sorted(sheets, key=lambda sheet: position.get(get_sheet_key(sheet), len(ordered_keys)))

    replace_sheets(user["_id"], reordered)
    return jsonify({"sheets": [serialize_sheet(sheet) for sheet in reordered]}), 200


@sheets_bp.delete("/sheets/<sheet_key>")
@jwt_required()
def delete_sheet(sheet_key):
    """Elimina la partitura de la biblioteca y sus archivos asociados en disco."""
    user, sheets, target = _find_sheet_by_key(sheet_key)
    replace_sheets(user["_id"], [sheet for sheet in sheets if sheet is not target])

    uploads = current_app.config["UPLOAD_FOLDER"]
    conversions = current_app.config["CONVERSIONS_FOLDER"]
    remove_quietly(
        *(os.path.join(uploads, target[field]) for field in ("filename", "audio") if target.get(field)),
        *(os.path.join(conversions, filename) for filename in _conversion_files(target)),
    )
    return jsonify({"message": "Partitura eliminada.", "deleted": serialize_sheet(target)}), 200


@sheets_bp.get("/sheets/<sheet_key>/score")
@jwt_required()
def get_score(sheet_key):
    """MusicXML vigente de la partitura (la última versión guardada o la salida del OMR), para el editor.

    Si hay versiones guardadas, devuelve también la salida original del OMR: el
    editor la compara con la vigente para saber qué compases ya se han corregido
    (en esos ya no avisa de las dudas del motor, que se refieren a lo que leyó).
    """
    _, _, sheet = _find_sheet_by_key(sheet_key)
    conversions = current_app.config["CONVERSIONS_FOLDER"]
    filename = current_musicxml_file(sheet)
    path = os.path.join(conversions, filename or "")
    if not filename or not os.path.isfile(path):
        return jsonify({"message": "El MusicXML de esta partitura ya no existe en el servidor."}), 404
    try:
        musicxml = read_musicxml(path)
        original = None
        if filename != sheet.get("musicxml") and sheet.get("musicxml"):
            original_path = os.path.join(conversions, sheet["musicxml"])
            original = read_musicxml(original_path) if os.path.isfile(original_path) else None
    except (ScoreError, UnicodeDecodeError, OSError):
        return jsonify({"message": "No se pudo leer el MusicXML de esta partitura."}), 500
    return jsonify(
        {
            "sheet_key": sheet_key,
            "name": sheet.get("name"),
            "engine": sheet.get("engine"),
            "version": current_version(sheet),
            "musicxml": musicxml,
            "original_musicxml": original,
            "confidence": read_confidence(sheet, conversions),
            "images": _page_image_paths(sheet),
            "review": sheet.get("review"),
        }
    ), 200


@sheets_bp.put("/sheets/<sheet_key>/musicxml")
@jwt_required()
def save_score(sheet_key):
    """Guarda el MusicXML corregido como versión nueva, sin tocar la salida original del OMR.

    Con ``review`` (opcional) se guarda a la vez el estado de la revisión. Si el
    MusicXML no ha cambiado (solo se han descartado avisos), no se crea versión.
    """
    user, sheets, sheet = _find_sheet_by_key(sheet_key)
    body = request.get_json(silent=True) or {}
    try:
        # La revisión se valida antes de escribir el archivo de la versión.
        review = update_review(sheet, body["review"]) if body.get("review") is not None else sheet.get("review")
        version = save_version(sheet, body.get("musicxml"), current_app.config["CONVERSIONS_FOLDER"])
    except ScoreError as error:
        return jsonify({"message": str(error)}), 400
    replace_sheets(user["_id"], sheets)
    return jsonify(
        {
            "message": "Partitura guardada." if version else "Revisión guardada (las notas no han cambiado).",
            "version": current_version(sheet),
            "created": version is not None,
            "review": review,
            **(version or {}),
        }
    ), 200


@sheets_bp.put("/sheets/<sheet_key>/review")
@jwt_required()
def save_review(sheet_key):
    """Apunta el estado de la revisión (al abrir el editor): avisos sin resolver y avisos descartados."""
    user, sheets, sheet = _find_sheet_by_key(sheet_key)
    try:
        review = update_review(sheet, request.get_json(silent=True))
    except ScoreError as error:
        return jsonify({"message": str(error)}), 400
    replace_sheets(user["_id"], sheets)
    return jsonify({"message": "Revisión guardada.", "review": review}), 200


@sheets_bp.get("/sheets/<sheet_key>/export/<export_format>")
@jwt_required()
def export_sheet(sheet_key, export_format):
    """Descarga la versión vigente en MusicXML, MIDI o PDF, nombrada como la partitura."""
    _, _, sheet = _find_sheet_by_key(sheet_key)
    if export_format not in EXPORT_FORMATS:
        formats = ", ".join(EXPORT_FORMATS)
        return jsonify({"message": f"Formato desconocido. Usa uno de estos: {formats}."}), 400
    filename = current_musicxml_file(sheet)
    path = os.path.join(current_app.config["CONVERSIONS_FOLDER"], filename or "")
    if not filename or not os.path.isfile(path):
        return jsonify({"message": "El MusicXML de esta partitura ya no existe en el servidor."}), 404
    try:
        content = export_score(read_musicxml(path), export_format)
    except (ScoreError, UnicodeDecodeError, OSError) as error:
        current_app.logger.warning("No se pudo exportar %s a %s: %s", sheet_key, export_format, error)
        return jsonify({"message": "No se pudo exportar la partitura."}), 500

    extension, mimetype = EXPORT_FORMATS[export_format]
    download_name = os.path.splitext(sheet.get("name") or "partitura")[0] + extension
    response = send_file(io.BytesIO(content), mimetype=mimetype, as_attachment=True, download_name=download_name)
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return response


@sheets_bp.get("/uploads/sheets/<filename>")
@jwt_required()
def download_source_file(filename):
    """Descarga el archivo original (imagen, PDF o audio) de una partitura del usuario."""
    sheet = _find_user_sheet(lambda sheet: filename in (sheet.get("filename"), sheet.get("audio")))
    return _send(current_app.config["UPLOAD_FOLDER"], filename, sheet)


@sheets_bp.get("/uploads/conversions/<filename>")
@jwt_required()
def download_conversion(filename):
    """Descarga un archivo generado de una partitura: MusicXML (original o corregido), metadatos o página del PDF."""
    sheet = _find_user_sheet(lambda sheet: filename in _conversion_files(sheet))
    extension = os.path.splitext(filename)[1].lower()
    return _send(current_app.config["CONVERSIONS_FOLDER"], filename, sheet, MUSICXML_MIMETYPES.get(extension))


def _conversion_files(sheet):
    """Archivos de la partitura en conversions/: salida del OMR, páginas del PDF y versiones corregidas."""
    return [
        *(sheet[field] for field in CONVERSION_FILE_FIELDS if sheet.get(field)),
        *(sheet.get("pages") or []),
        *version_files(sheet),
    ]


def _page_image_paths(sheet):
    """Rutas de la API de las imágenes de las páginas (en orden), o lista vacía.

    Son las páginas renderizadas de un PDF (``pages``), la página de un PDF
    convertido antes de admitir varias (``page``) o la foto normalizada.
    """
    if sheet.get("pages"):
        return [f"/uploads/conversions/{page}" for page in sheet["pages"]]
    if sheet.get("page"):
        return [f"/uploads/conversions/{sheet['page']}"]
    filename = sheet.get("filename") or ""
    if sheet.get("type") == "omr" and filename and not filename.lower().endswith(".pdf"):
        return [f"/uploads/sheets/{filename}"]
    return []


def _find_sheet_by_key(sheet_key):
    """``(usuario, partituras, partitura)`` para ``sheet_key`` del usuario autenticado (404 si no hay)."""
    user = get_current_user()
    sheets = user.get("sheets", [])
    sheet = next((sheet for sheet in sheets if get_sheet_key(sheet) == sheet_key), None)
    if sheet is None:
        abort(404, description="Partitura no encontrada.")
    return user, sheets, sheet


def _find_user_sheet(predicate):
    """Partitura del usuario autenticado que cumple ``predicate`` (404 si no hay)."""
    user = get_current_user()
    sheet = next((sheet for sheet in user.get("sheets", []) if predicate(sheet)), None)
    if sheet is None:
        abort(404, description="Archivo no encontrado.")
    return sheet


def _send(folder, filename, sheet, mimetype=None):
    """Envía el archivo como descarga, nombrado como la partitura y sin caché."""
    if not os.path.isfile(os.path.join(folder, filename)):
        abort(404, description="El archivo ya no existe en el servidor.")

    extension = os.path.splitext(filename)[1]
    download_name = os.path.splitext(sheet.get("name") or "partitura")[0] + extension
    response = send_from_directory(folder, filename, as_attachment=True, download_name=download_name, mimetype=mimetype)
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return response
