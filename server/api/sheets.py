"""Biblioteca de partituras del usuario: listar, reordenar, borrar y descargar archivos."""

import os

from flask import Blueprint, abort, current_app, jsonify, request, send_from_directory
from flask_jwt_extended import jwt_required

from services.storage import remove_quietly
from services.users import get_current_user, get_sheet_key, replace_sheets, serialize_sheet

sheets_bp = Blueprint("sheets", __name__)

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
    user = get_current_user()
    sheets = user.get("sheets", [])
    target = next((sheet for sheet in sheets if get_sheet_key(sheet) == sheet_key), None)
    if target is None:
        return jsonify({"message": "Partitura no encontrada."}), 404

    replace_sheets(user["_id"], [sheet for sheet in sheets if sheet is not target])

    uploads = current_app.config["UPLOAD_FOLDER"]
    conversions = current_app.config["CONVERSIONS_FOLDER"]
    remove_quietly(
        *(os.path.join(uploads, target[field]) for field in ("filename", "audio") if target.get(field)),
        *(os.path.join(conversions, target[field]) for field in ("omr", "musicxml", "reading") if target.get(field)),
    )
    return jsonify({"message": "Partitura eliminada.", "deleted": serialize_sheet(target)}), 200


@sheets_bp.get("/uploads/sheets/<filename>")
@jwt_required()
def download_source_file(filename):
    """Descarga el archivo original (imagen, PDF o audio) de una partitura del usuario."""
    sheet = _find_user_sheet(lambda sheet: filename in (sheet.get("filename"), sheet.get("audio")))
    return _send(current_app.config["UPLOAD_FOLDER"], filename, sheet)


@sheets_bp.get("/uploads/conversions/<filename>")
@jwt_required()
def download_conversion(filename):
    """Descarga el MusicXML (o los metadatos ``.omr.json``) de una partitura del usuario."""
    sheet = _find_user_sheet(lambda sheet: filename in (sheet.get("musicxml"), sheet.get("omr")))
    extension = os.path.splitext(filename)[1].lower()
    return _send(current_app.config["CONVERSIONS_FOLDER"], filename, sheet, MUSICXML_MIMETYPES.get(extension))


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
