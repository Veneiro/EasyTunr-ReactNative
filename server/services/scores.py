"""Partitura editable de cada conversión: lectura y versiones corregidas.

La salida del OMR (``sheet["musicxml"]``) no se modifica nunca: hace falta para
las métricas y para medir cuánto corrige el usuario. Cada vez que el usuario
guarda desde el editor se añade una versión nueva (``sheet["versions"]``, de la
más antigua a la más reciente) y el editor abre siempre la última.
"""

import json
import logging
import os
import posixpath
import zipfile
from datetime import UTC, datetime
from xml.etree import ElementTree

logger = logging.getLogger(__name__)

# Raíces válidas de un documento MusicXML.
MUSICXML_ROOTS = {"score-partwise", "score-timewise"}

# Una partitura de varias páginas ronda los cientos de KB: 5 MB deja margen de sobra.
MAX_MUSICXML_BYTES = 5 * 1024 * 1024


class ScoreError(ValueError):
    """Partitura inválida o ilegible, con un mensaje apto para el usuario."""


def current_version(sheet):
    """Número de la versión vigente: 0 es la salida del OMR, 1..n las guardadas por el usuario."""
    return len(sheet.get("versions") or [])


def current_musicxml_file(sheet):
    """Nombre del archivo de la versión vigente (la última guardada o la del OMR)."""
    versions = sheet.get("versions") or []
    return versions[-1]["musicxml"] if versions else sheet.get("musicxml")


def version_files(sheet):
    """Nombres de los archivos de todas las versiones guardadas por el usuario."""
    return [version["musicxml"] for version in sheet.get("versions") or [] if version.get("musicxml")]


def read_musicxml(path):
    """Devuelve el texto MusicXML de ``path``, sea plano o comprimido (.mxl)."""
    if zipfile.is_zipfile(path):
        return _read_compressed_musicxml(path)
    with open(path, encoding="utf-8") as file:
        return file.read()


def read_confidence(sheet, conversions_folder):
    """Confianza por compás que dio el motor (``confidence.json``), o ``None`` si no hay.

    Solo copisteria la da. Se refiere a los compases de la salida del OMR por su
    número, así que sigue valiendo para las versiones corregidas mientras no se
    añadan o borren compases.
    """
    filename = sheet.get("confidence")
    if not filename:
        return None
    try:
        with open(os.path.join(conversions_folder, filename), encoding="utf-8") as file:
            confidence = json.load(file)
    except (OSError, ValueError) as error:
        logger.warning("No se pudo leer %s: %s", filename, error)
        return None
    return confidence if confidence.get("aligned") else None


def validate_musicxml(text):
    """Comprueba que ``text`` es un MusicXML bien formado. Lanza ``ScoreError`` si no."""
    if not isinstance(text, str) or not text.strip():
        raise ScoreError("Falta el contenido MusicXML.")
    if len(text.encode("utf-8")) > MAX_MUSICXML_BYTES:
        raise ScoreError("La partitura es demasiado grande.")
    try:
        # ElementTree no resuelve entidades externas ni descarga el DTD del DOCTYPE.
        root = ElementTree.fromstring(text.encode("utf-8"))
    except ElementTree.ParseError as error:
        raise ScoreError(f"El MusicXML no está bien formado: {error}") from error
    if root.tag not in MUSICXML_ROOTS:
        raise ScoreError("El documento no es una partitura MusicXML.")


def save_version(sheet, text, conversions_folder, now=None):
    """Guarda ``text`` como versión nueva de ``sheet`` y devuelve la entrada añadida.

    Modifica ``sheet`` (añade la versión a ``sheet["versions"]``); persistirlo en
    la base de datos es cosa de quien llama.
    """
    validate_musicxml(text)
    original = sheet.get("musicxml")
    if not original:
        raise ScoreError("Esta partitura no tiene MusicXML.")

    number = current_version(sheet) + 1
    base = original.split(".", 1)[0]
    filename = f"{base}.v{number}.musicxml"
    with open(os.path.join(conversions_folder, filename), "w", encoding="utf-8") as file:
        file.write(text)

    version = {"musicxml": filename, "saved_at": (now or datetime.now(UTC)).isoformat()}
    sheet["versions"] = [*(sheet.get("versions") or []), version]
    return version


def _read_compressed_musicxml(path):
    """Lee la partitura principal de un .mxl (la que indica META-INF/container.xml)."""
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        rootfile = None
        if "META-INF/container.xml" in names:
            container = ElementTree.fromstring(archive.read("META-INF/container.xml"))
            element = next((el for el in container.iter() if el.tag.endswith("rootfile")), None)
            rootfile = element.get("full-path") if element is not None else None
        if rootfile is None:
            rootfile = next(
                (name for name in names if not name.startswith("META-INF/") and name.endswith((".xml", ".musicxml"))),
                None,
            )
        if rootfile is None or posixpath.normpath(rootfile) not in names:
            raise ScoreError("El archivo .mxl no contiene ninguna partitura.")
        return archive.read(posixpath.normpath(rootfile)).decode("utf-8")
