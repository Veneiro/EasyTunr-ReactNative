"""Conversión de una imagen o PDF de partitura a MusicXML (OMR)."""

import json
import os
from datetime import UTC, datetime

from PIL import Image, ImageOps, UnidentifiedImageError

from services import ConversionError
from services.storage import remove_quietly

# Lado máximo en píxeles: ~300 DPI de un A4, la resolución con la que se entrenaron los modelos.
MAX_IMAGE_SIDE = 3500

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".pdf"}


def is_allowed_file(filename):
    """Indica si la extensión del archivo es una imagen o PDF admitido."""
    extension = os.path.splitext(filename or "")[1].lower()
    return extension in ALLOWED_EXTENSIONS


def convert_image_to_musicxml(source_path, conversions_folder, engine):
    """Transcribe ``source_path`` con el motor OMR ``engine`` y guarda el resultado en ``conversions_folder``.

    Las imágenes se normalizan a PNG (rotación EXIF y tamaño máximo); los PDF se
    pasan tal cual (cada motor los renderiza). El archivo de entrada se conserva
    para poder mostrarlo después junto a la partitura.

    Devuelve los campos de la partitura que se guardan en MongoDB.
    """
    os.makedirs(conversions_folder, exist_ok=True)
    is_pdf = source_path.lower().endswith(".pdf")
    input_path = source_path if is_pdf else _normalize_image(source_path)
    base = os.path.splitext(os.path.basename(input_path))[0]

    try:
        result = engine.transcribe(input_path)
    except Exception:
        remove_quietly(input_path)
        raise

    extension = ".mxl" if _is_compressed_musicxml(result.musicxml_path) else ".musicxml"
    musicxml_file = f"{base}{extension}"
    os.replace(result.musicxml_path, os.path.join(conversions_folder, musicxml_file))

    # Archivos extra del motor (p. ej. reading.json de copisteria: cajas y confianza por símbolo).
    extras = {}
    for key, path in result.extras.items():
        extras[key] = f"{base}.{key}{os.path.splitext(path)[1]}"
        os.replace(path, os.path.join(conversions_folder, extras[key]))

    omr_file = f"{base}.omr.json"
    metadata = {
        "engine": engine.name,
        "source": os.path.basename(input_path),
        "musicxml": musicxml_file,
        **extras,
        "created_at": datetime.now(UTC).isoformat(),
    }
    with open(os.path.join(conversions_folder, omr_file), "w", encoding="utf-8") as file:
        json.dump(metadata, file, indent=2)

    return {
        "type": "omr",
        "filename": os.path.basename(input_path),
        "omr": omr_file,
        "musicxml": musicxml_file,
        "engine": engine.name,
        **extras,
    }


def _normalize_image(image_path):
    """Aplica la rotación EXIF de las fotos de móvil, limita el tamaño y guarda como PNG.

    Devuelve la ruta del PNG resultante (el original se borra si era otro archivo).
    """
    try:
        with Image.open(image_path) as image:
            normalized = ImageOps.exif_transpose(image).convert("RGB")
    except (UnidentifiedImageError, OSError) as error:
        remove_quietly(image_path)
        raise ConversionError("Formato de imagen no soportado. Usa una imagen JPG o PNG.") from error

    if max(normalized.size) > MAX_IMAGE_SIDE:
        normalized.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), Image.Resampling.LANCZOS)

    png_path = f"{os.path.splitext(image_path)[0]}.png"
    normalized.save(png_path)
    if png_path != image_path:
        remove_quietly(image_path)
    return png_path


def _is_compressed_musicxml(path):
    """Un .mxl es un ZIP: se reconoce por la cabecera ``PK``."""
    with open(path, "rb") as file:
        return file.read(2) == b"PK"
