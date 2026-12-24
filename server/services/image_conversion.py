"""Conversión de partituras (una imagen, varias fotos o un PDF de una o varias páginas) a MusicXML (OMR)."""

import json
import logging
import os
import shutil
from datetime import UTC, datetime
from xml.etree import ElementTree

import pypdfium2 as pdfium
from PIL import Image, ImageOps, UnidentifiedImageError

from omr import OMRError
from services import ConversionError
from services.image_preprocess import preprocess_photo
from services.score_merge import merge_confidence, merge_musicxml
from services.scores import read_musicxml
from services.storage import remove_quietly

logger = logging.getLogger(__name__)

# Lado máximo en píxeles: ~300 DPI de un A4, la resolución con la que se entrenaron los modelos.
MAX_IMAGE_SIDE = 3500

# Una partitura de más páginas tardaría demasiado (cada una son decenas de segundos en CPU).
MAX_PAGES = 20
PDF_DPI = 300

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".pdf"}


def is_allowed_file(filename):
    """Indica si la extensión del archivo es una imagen o PDF admitido."""
    extension = os.path.splitext(filename or "")[1].lower()
    return extension in ALLOWED_EXTENSIONS


def convert_image_to_musicxml(source_path, conversions_folder, engine, on_progress=None, preprocess=False):
    """Transcribe ``source_path`` con el motor OMR ``engine`` y guarda el resultado en ``conversions_folder``.

    ``source_path`` es una imagen, un PDF o una lista de imágenes (las páginas de
    un escaneo, en orden). Las imágenes se normalizan a PNG (rotación EXIF y
    tamaño máximo). Con varias páginas se transcribe cada una y se unen
    (``_convert_pages``). El archivo de entrada se conserva para poder mostrarlo
    junto a la partitura.

    Con ``preprocess`` las fotos se corrigen antes (perspectiva, inclinación y
    luz, ver ``image_preprocess``); los PDF no. Se guarda la imagen corregida,
    porque las cajas de los compases que da el motor se refieren a ella.

    ``on_progress(hechas, total)`` se llama antes de cada página.
    Devuelve los campos de la partitura que se guardan en MongoDB.
    """
    os.makedirs(conversions_folder, exist_ok=True)
    if isinstance(source_path, list | tuple):
        if len(source_path) > 1:
            return _convert_photos(list(source_path), conversions_folder, engine, on_progress, preprocess)
        source_path = source_path[0]
    if source_path.lower().endswith(".pdf"):
        base = os.path.splitext(os.path.basename(source_path))[0]
        pages = _render_pdf_pages(source_path, conversions_folder, base)
        return _convert_pages(pages, conversions_folder, engine, base, os.path.basename(source_path), on_progress)

    input_path, steps = _normalize_image(source_path, preprocess)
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

    return _finish(conversions_folder, engine, base, os.path.basename(input_path), musicxml_file, extras, [steps])


def _convert_photos(paths, conversions_folder, engine, on_progress, preprocess):
    """Varias fotos como páginas de una partitura (p. ej. un escaneo de varias páginas).

    La primera foto normalizada se queda en ``uploads/`` como archivo original
    (la miniatura de la biblioteca); cada página va a ``<base>.p<n>.png``.
    """
    if len(paths) > MAX_PAGES:
        remove_quietly(*paths)
        raise ConversionError(f"Has subido {len(paths)} páginas; como máximo se convierten {MAX_PAGES}.")
    normalized, steps = [], []
    try:
        for path in paths:
            png_path, page_steps = _normalize_image(path, preprocess)
            normalized.append(png_path)
            steps.append(page_steps)
    except ConversionError:
        remove_quietly(*normalized, *paths)
        raise
    base = os.path.splitext(os.path.basename(normalized[0]))[0]
    pages = []
    for index, path in enumerate(normalized, start=1):
        name = f"{base}.p{index}.png"
        shutil.copyfile(path, os.path.join(conversions_folder, name))
        pages.append(name)
    remove_quietly(*normalized[1:])
    try:
        source = os.path.basename(normalized[0])
        return _convert_pages(pages, conversions_folder, engine, base, source, on_progress, steps)
    except Exception:
        remove_quietly(normalized[0])
        raise


def _convert_pages(images, conversions_folder, engine, base, source, on_progress, steps=None):
    """Transcribe página a página (``images``, en ``conversions_folder``) y une el resultado.

    Las páginas que el motor no puede leer (una portada, una página en blanco)
    se saltan y se anotan en ``skipped_pages``; si no se puede leer ninguna, se
    lanza el error de la primera. Las imágenes de las páginas leídas se quedan
    (``pages``) para mostrarlas junto al editor.
    """
    texts, confidences, readings, pages, skipped, first_error = [], [], [], [], [], None
    for index, image in enumerate(images):
        if on_progress:
            on_progress(index, len(images))
        try:
            result = engine.transcribe(os.path.join(conversions_folder, image))
        except (OMRError, ConversionError) as error:
            logger.warning("Página %d de %s sin leer: %s", index + 1, source, error)
            first_error = first_error or error
            skipped.append(index + 1)
            remove_quietly(os.path.join(conversions_folder, image))
            continue
        try:
            texts.append(read_musicxml(result.musicxml_path))
            confidences.append(_read_json(result.extras.get("confidence")))
            readings.append(_read_json(result.extras.get("reading")))
            pages.append(image)
        finally:
            remove_quietly(result.musicxml_path, *result.extras.values())

    if not texts:
        if len(images) == 1 or first_error is None:
            raise first_error or ConversionError("No hay páginas que convertir.")
        raise ConversionError(f"No se pudo leer ninguna página. En la primera: {first_error}")

    try:
        musicxml, numberings = merge_musicxml(texts)
    except (ValueError, ElementTree.ParseError) as error:
        remove_quietly(*(os.path.join(conversions_folder, page) for page in pages))
        raise ConversionError("No se pudieron unir las páginas de la partitura.") from error
    musicxml_file = f"{base}.musicxml"
    with open(os.path.join(conversions_folder, musicxml_file), "w", encoding="utf-8") as file:
        file.write(musicxml)

    extras = {}
    confidence = merge_confidence(confidences, numberings)
    if confidence is not None:
        extras["confidence"] = _write_json(conversions_folder, f"{base}.confidence.json", confidence)
    if any(reading is not None for reading in readings):
        extras["reading"] = _write_json(conversions_folder, f"{base}.reading.json", {"pages": readings})
    extras["pages"] = pages
    if skipped:
        extras["skipped_pages"] = skipped
    return _finish(conversions_folder, engine, base, source, musicxml_file, extras, steps)


def _render_pdf_pages(pdf_path, folder, base):
    """Renderiza cada página del PDF a PNG (300 ppp, como un escaneo) y devuelve sus nombres."""
    try:
        pdf = pdfium.PdfDocument(pdf_path)
    except pdfium.PdfiumError as error:
        raise ConversionError("No se pudo abrir el PDF (¿está dañado o protegido con contraseña?).") from error
    try:
        if len(pdf) == 0:
            raise ConversionError("El PDF no tiene páginas.")
        if len(pdf) > MAX_PAGES:
            raise ConversionError(f"El PDF tiene {len(pdf)} páginas; como máximo se convierten {MAX_PAGES}.")
        names = []
        for index, page in enumerate(pdf, start=1):
            width, height = page.get_size()  # en puntos (1/72 de pulgada)
            scale = min(PDF_DPI / 72, MAX_IMAGE_SIDE / max(width, height))
            name = f"{base}.p{index}.png"
            page.render(scale=scale).to_pil().convert("RGB").save(os.path.join(folder, name))
            names.append(name)
        return names
    finally:
        pdf.close()


def _finish(conversions_folder, engine, base, source, musicxml_file, extras, steps=None):
    """Escribe ``<base>.omr.json`` (metadatos de la conversión) y devuelve los campos de la partitura.

    ``steps`` son los pasos de preprocesado de cada foto subida (``None`` con un PDF).
    """
    omr_file = f"{base}.omr.json"
    metadata = {
        "engine": engine.name,
        "source": source,
        "musicxml": musicxml_file,
        **extras,
        "preprocessing": steps,
        "created_at": datetime.now(UTC).isoformat(),
    }
    with open(os.path.join(conversions_folder, omr_file), "w", encoding="utf-8") as file:
        json.dump(metadata, file, indent=2)
    return {
        "type": "omr",
        "filename": source,
        "omr": omr_file,
        "musicxml": musicxml_file,
        "engine": engine.name,
        **extras,
    }


def _read_json(path):
    """Contenido de un JSON del motor, o ``None`` si no lo dio o no se puede leer."""
    if not path:
        return None
    try:
        with open(path, encoding="utf-8") as file:
            return json.load(file)
    except (OSError, ValueError) as error:
        logger.warning("No se pudo leer %s: %s", path, error)
        return None


def _write_json(folder, name, data):
    with open(os.path.join(folder, name), "w", encoding="utf-8") as file:
        json.dump(data, file)
    return name


def _normalize_image(image_path, preprocess=False):
    """Aplica la rotación EXIF de las fotos de móvil, limita el tamaño y guarda como PNG.

    Con ``preprocess`` corrige además la foto, antes de reducirla. Devuelve la ruta
    del PNG (el original se borra si era otro archivo) y los pasos aplicados.
    """
    try:
        with Image.open(image_path) as image:
            normalized = ImageOps.exif_transpose(image).convert("RGB")
    except (UnidentifiedImageError, OSError) as error:
        remove_quietly(image_path)
        raise ConversionError("Formato de imagen no soportado. Usa una imagen JPG o PNG.") from error

    steps = []
    if preprocess:
        normalized, steps = preprocess_photo(normalized)
        logger.info("Preprocesado de %s: %s", os.path.basename(image_path), ", ".join(steps) or "sin cambios")
    if max(normalized.size) > MAX_IMAGE_SIDE:
        normalized.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), Image.Resampling.LANCZOS)

    png_path = f"{os.path.splitext(image_path)[0]}.png"
    normalized.save(png_path)
    if png_path != image_path:
        remove_quietly(image_path)
    return png_path, steps


def _is_compressed_musicxml(path):
    """Un .mxl es un ZIP: se reconoce por la cabecera ``PK``."""
    with open(path, "rb") as file:
        return file.read(2) == b"PK"
