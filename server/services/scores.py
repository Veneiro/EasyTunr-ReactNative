"""Partitura editable de cada conversión: lectura y versiones corregidas.

La salida del OMR (``sheet["musicxml"]``) no se modifica nunca: hace falta para
las métricas y para medir cuánto corrige el usuario. Cada vez que el usuario
guarda desde el editor se añade una versión nueva (``sheet["versions"]``, de la
más antigua a la más reciente) y el editor abre siempre la última.

El estado de la revisión (``sheet["review"]``) lo calcula el editor, que es quien
comprueba los avisos: cuándo se abrió por primera vez, cuántos avisos quedan sin
resolver en la versión guardada y qué avisos ha descartado el usuario porque no
eran errores. La biblioteca lo usa para distinguir «Sin revisar», «En corrección»
y «Corregida».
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

# Límites de los avisos descartados (cada uno es "<compás>:<tipo>", p. ej. "12:length").
MAX_DISMISSED = 5000
MAX_DISMISSED_KEY_LENGTH = 64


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

    Si ``text`` es igual que la versión vigente (p. ej. solo se han descartado
    avisos), no se crea ninguna versión y devuelve ``None``.

    Modifica ``sheet`` (añade la versión a ``sheet["versions"]``); persistirlo en
    la base de datos es cosa de quien llama.
    """
    validate_musicxml(text)
    original = sheet.get("musicxml")
    if not original:
        raise ScoreError("Esta partitura no tiene MusicXML.")
    if _same_as_current(sheet, text, conversions_folder):
        return None

    number = current_version(sheet) + 1
    base = original.split(".", 1)[0]
    filename = f"{base}.v{number}.musicxml"
    with open(os.path.join(conversions_folder, filename), "w", encoding="utf-8") as file:
        file.write(text)

    version = {"musicxml": filename, "saved_at": (now or datetime.now(UTC)).isoformat()}
    sheet["versions"] = [*(sheet.get("versions") or []), version]
    return version


def update_review(sheet, data, now=None):
    """Apunta en ``sheet["review"]`` el estado de la revisión que manda el editor y lo devuelve.

    ``data`` es ``{"warnings": int, "dismissed": [str]}``: los avisos que quedan
    sin resolver en la versión guardada y los descartados por el usuario. La
    primera vez se apunta también cuándo se abrió (``opened_at``). Lanza
    ``ScoreError`` si los datos no son válidos.
    """
    if not isinstance(data, dict):
        raise ScoreError("Falta el estado de la revisión.")
    warnings = data.get("warnings")
    if isinstance(warnings, bool) or not isinstance(warnings, int) or warnings < 0:
        raise ScoreError("El número de avisos debe ser un entero no negativo.")
    dismissed = data.get("dismissed", [])
    if (
        not isinstance(dismissed, list)
        or len(dismissed) > MAX_DISMISSED
        or not all(isinstance(key, str) and 0 < len(key) <= MAX_DISMISSED_KEY_LENGTH for key in dismissed)
    ):
        raise ScoreError("La lista de avisos descartados no es válida.")

    stamp = (now or datetime.now(UTC)).isoformat()
    previous = sheet.get("review") or {}
    review = {
        "opened_at": previous.get("opened_at") or stamp,
        "updated_at": stamp,
        "warnings": warnings,
        # Sin repetidos y en un orden estable.
        "dismissed": sorted(set(dismissed)),
    }
    sheet["review"] = review
    return review


def _same_as_current(sheet, text, conversions_folder):
    """Si ``text`` coincide con el MusicXML de la versión vigente."""
    path = os.path.join(conversions_folder, current_musicxml_file(sheet) or "")
    try:
        return os.path.isfile(path) and read_musicxml(path) == text
    except (ScoreError, UnicodeDecodeError, OSError):
        return False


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
