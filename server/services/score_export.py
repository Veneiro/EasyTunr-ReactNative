"""Exportación de la partitura vigente a MusicXML, MIDI o PDF.

El MIDI y el PDF se generan con Verovio, la misma librería con la que dibuja el
editor (decisión D3), así que el PDF se parece a lo que el usuario ve al
corregir. Verovio dibuja cada página en SVG; CairoSVG pasa cada una a PDF y
pypdfium2 (que ya se usa para leer PDF) las junta en un solo documento.

Se genera al pedirlo, sin guardar nada: una partitura de pocas páginas tarda
menos de un segundo y así nunca hay un PDF desfasado respecto a la última versión.
"""

import base64
import io

from services.scores import ScoreError, validate_musicxml

# Formato → (extensión, tipo MIME).
EXPORT_FORMATS = {
    "musicxml": (".musicxml", "application/vnd.recordare.musicxml+xml"),
    "midi": (".mid", "audio/midi"),
    "pdf": (".pdf", "application/pdf"),
}

# Página A4 (Verovio mide en décimas de milímetro) con márgenes de imprenta.
PDF_OPTIONS = {
    "pageWidth": 2100,
    "pageHeight": 2970,
    "pageMarginTop": 100,
    "pageMarginBottom": 100,
    "pageMarginLeft": 100,
    "pageMarginRight": 100,
    "scale": 40,
    "adjustPageHeight": False,
    "header": "auto",
    "footer": "none",
    "breaks": "auto",
}

# Verovio da al SVG un ancho en píxeles que depende de ``scale``; CairoSVG lo
# reescala a A4 exacto (210 × 297 mm a 96 píxeles por pulgada).
A4_PIXELS = (210 / 25.4 * 96, 297 / 25.4 * 96)


def export_score(musicxml, export_format):
    """Devuelve los bytes de ``musicxml`` en ``export_format`` (``musicxml``, ``midi`` o ``pdf``).

    Lanza ``ScoreError`` si el formato no existe o Verovio no puede leer la partitura.
    """
    if export_format not in EXPORT_FORMATS:
        raise ScoreError(f"Formato de exportación desconocido: {export_format}.")
    # Verovio «carga» cualquier texto sin quejarse: se valida antes.
    validate_musicxml(musicxml)
    if export_format == "musicxml":
        return musicxml.encode("utf-8")
    if export_format == "midi":
        return _to_midi(musicxml)
    return _to_pdf(musicxml)


def _toolkit(musicxml, options=None):
    """Toolkit de Verovio con la partitura cargada (uno por petición: no se comparte entre hilos)."""
    import verovio  # Import diferido: solo lo necesita la exportación.

    toolkit = verovio.toolkit()
    toolkit.setOptions({"inputFrom": "musicxml", **(options or {})})
    if not toolkit.loadData(musicxml):
        raise ScoreError("No se pudo leer la partitura para exportarla.")
    return toolkit


def _to_midi(musicxml):
    encoded = _toolkit(musicxml).renderToMIDI()
    if not encoded:
        raise ScoreError("No se pudo generar el MIDI de la partitura.")
    return base64.b64decode(encoded)


def _to_pdf(musicxml):
    import cairosvg
    import pypdfium2 as pdfium

    toolkit = _toolkit(musicxml, PDF_OPTIONS)
    document = pdfium.PdfDocument.new()
    try:
        for page in range(1, toolkit.getPageCount() + 1):
            svg = toolkit.renderToSVG(page)
            content = cairosvg.svg2pdf(
                bytestring=svg.encode("utf-8"), output_width=A4_PIXELS[0], output_height=A4_PIXELS[1]
            )
            page_pdf = pdfium.PdfDocument(content)
            try:
                document.import_pages(page_pdf)
            finally:
                page_pdf.close()
        if len(document) == 0:
            raise ScoreError("La partitura no tiene ninguna página que exportar.")
        buffer = io.BytesIO()
        document.save(buffer)
        return buffer.getvalue()
    finally:
        document.close()
