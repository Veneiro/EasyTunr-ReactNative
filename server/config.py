"""Configuración del servidor.

Los valores se leen de las variables de entorno y, como respaldo, de ``server/.env``
(las variables reales del sistema tienen prioridad). ``load_dotenv`` vuelca el
``.env`` en ``os.environ`` para que también lo vean otros módulos, como el
pipeline OMR.
"""

import os
from datetime import timedelta

from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
CONVERSIONS_FOLDER = os.path.join(UPLOAD_FOLDER, "conversions")

DEFAULT_TOKEN_LIFETIME_SECONDS = 600
MIN_JWT_SECRET_LENGTH = 32

load_dotenv(os.path.join(BASE_DIR, ".env"), override=False)


def env_bool(name, default=False):
    """Interpreta una variable de entorno como booleano ("1", "true", "yes", "on")."""
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_int(name, default):
    """Interpreta una variable de entorno como entero, con valor por defecto si no es válida."""
    try:
        return int(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def load_config():
    """Devuelve el diccionario de configuración de Flask, validando lo obligatorio."""
    mongo_uri = os.getenv("MONGO_URI")
    jwt_secret = os.getenv("JWT_SECRET_KEY")

    if not mongo_uri:
        raise RuntimeError("MONGO_URI no está configurada (ver server/.env.example).")
    if not jwt_secret:
        raise RuntimeError("JWT_SECRET_KEY no está configurada (ver server/.env.example).")

    token_lifetime = env_int("JWT_ACCESS_TOKEN_EXPIRES_SECONDS", DEFAULT_TOKEN_LIFETIME_SECONDS)

    return {
        "MONGO_URI": mongo_uri,
        "JWT_SECRET_KEY": jwt_secret,
        "JWT_ACCESS_TOKEN_EXPIRES": timedelta(seconds=token_lifetime),
        "UPLOAD_FOLDER": UPLOAD_FOLDER,
        "CONVERSIONS_FOLDER": CONVERSIONS_FOLDER,
        "OMR_PREPROCESS": env_bool("OMR_PREPROCESS"),
    }
