"""Acceso a los usuarios y a sus partituras en MongoDB.

Cada usuario es un documento de la colección ``users`` con una lista embebida
``sheets`` (una entrada por conversión, en el orden que el usuario elige).
"""

from bson import ObjectId
from flask import abort
from flask_jwt_extended import get_jwt_identity

from extensions import mongo

# Campos que identifican una partitura, por orden de preferencia. Los datos
# antiguos no tienen todos, así que se usa el primero disponible.
_SHEET_KEY_FIELDS = ("sheet_key", "musicxml", "omr", "audio", "filename", "name")


def current_user_id():
    """Id (string) del usuario autenticado según el JWT."""
    return get_jwt_identity()


def get_current_user():
    """Documento del usuario autenticado; responde 404 si ya no existe."""
    user = mongo.db.users.find_one({"_id": ObjectId(current_user_id())})
    if user is None:
        abort(404, description="Usuario no encontrado.")
    return user


def get_sheet_key(sheet):
    """Identificador estable de una partitura dentro de la lista del usuario."""
    for field in _SHEET_KEY_FIELDS:
        value = sheet.get(field)
        if value:
            return str(value)
    return ""


def serialize_sheet(sheet):
    """Convierte una partitura en un dict apto para JSON, con su ``sheet_key``."""
    serialized = {key: str(value) if isinstance(value, ObjectId) else value for key, value in sheet.items()}
    serialized["sheet_key"] = get_sheet_key(serialized)
    return serialized


def add_sheet(user_id, sheet):
    """Añade una partitura al final de la lista del usuario."""
    mongo.db.users.update_one({"_id": ObjectId(user_id)}, {"$push": {"sheets": sheet}})


def replace_sheets(user_id, sheets):
    """Sustituye la lista completa de partituras del usuario."""
    mongo.db.users.update_one({"_id": ObjectId(user_id)}, {"$set": {"sheets": sheets}})
