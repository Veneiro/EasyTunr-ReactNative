"""Gestión de los archivos subidos en disco (``server/uploads``)."""

import logging
import os
import uuid

logger = logging.getLogger(__name__)


def save_upload(file, folder, default_extension):
    """Guarda un archivo subido con un nombre UUID único.

    Devuelve ``(ruta_absoluta, nombre_de_archivo)``. Se conserva la extensión
    original en minúsculas, o ``default_extension`` si no tiene.
    """
    os.makedirs(folder, exist_ok=True)
    extension = os.path.splitext(file.filename or "")[1].lower() or default_extension
    filename = f"{uuid.uuid4()}{extension}"
    path = os.path.join(folder, filename)
    file.save(path)
    return path, filename


def remove_quietly(*paths):
    """Borra los archivos indicados ignorando los que no existen o no se pueden borrar."""
    for path in paths:
        if not path or not os.path.isfile(path):
            continue
        try:
            os.remove(path)
        except OSError as error:
            logger.warning("No se pudo borrar %s: %s", path, error)
