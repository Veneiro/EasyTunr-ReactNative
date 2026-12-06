"""Exportación de la partitura a MusicXML, MIDI y PDF (con Verovio de verdad)."""

import io

import pytest

from services.score_export import EXPORT_FORMATS, export_score
from services.scores import ScoreError

pytest.importorskip("verovio")

MEASURE = (
    '<measure number="{number}">{attributes}'
    "<note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type></note>"
    "<note><pitch><step>E</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type></note>"
    "<note><pitch><step>G</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type></note>"
    "<note><rest/><duration>1</duration><type>quarter</type></note></measure>"
)
ATTRIBUTES = (
    "<attributes><divisions>1</divisions><key><fifths>0</fifths></key>"
    "<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>"
)


def score(measures):
    """Partitura de una parte con ``measures`` compases de do-mi-sol y silencio."""
    body = "".join(
        MEASURE.format(number=number, attributes=ATTRIBUTES if number == 1 else "") for number in range(1, measures + 1)
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">'
        "<work><work-title>Prueba</work-title></work>"
        '<part-list><score-part id="P1"><part-name>Flauta</part-name></score-part></part-list>'
        f'<part id="P1">{body}</part></score-partwise>'
    )


def pdf_pages(content):
    import pypdfium2 as pdfium

    document = pdfium.PdfDocument(io.BytesIO(content))
    try:
        return len(document)
    finally:
        document.close()


def require_cairo():
    """CairoSVG necesita la librería del sistema libcairo (está en la imagen de Docker)."""
    try:
        import cairosvg  # noqa: F401
    except (ImportError, OSError):
        pytest.skip("CairoSVG o libcairo no están instalados")


def test_musicxml_is_exported_unchanged():
    text = score(2)
    assert export_score(text, "musicxml") == text.encode("utf-8")


def test_unknown_format_is_rejected():
    with pytest.raises(ScoreError):
        export_score(score(1), "mp3")


def test_every_format_has_extension_and_mimetype():
    assert set(EXPORT_FORMATS) == {"musicxml", "midi", "pdf"}
    assert all(extension.startswith(".") and "/" in mimetype for extension, mimetype in EXPORT_FORMATS.values())


def test_midi_has_header_and_notes():
    content = export_score(score(4), "midi")
    assert content.startswith(b"MThd")
    assert b"MTrk" in content
    # 12 notas → 12 eventos «note on» (0x9n) con velocidad distinta de cero.
    note_ons = sum(1 for index in range(len(content) - 2) if content[index] & 0xF0 == 0x90 and content[index + 2] > 0)
    assert note_ons >= 12


@pytest.mark.parametrize("export_format", ["musicxml", "midi", "pdf"])
def test_unreadable_score_is_an_error(export_format):
    with pytest.raises(ScoreError):
        export_score("esto no es una partitura", export_format)


def test_pdf_of_a_short_score_has_one_page():
    require_cairo()
    content = export_score(score(4), "pdf")
    assert content.startswith(b"%PDF")
    assert pdf_pages(content) == 1


def test_pdf_of_a_long_score_has_several_a4_pages():
    require_cairo()
    import pypdfium2 as pdfium

    content = export_score(score(400), "pdf")
    assert pdf_pages(content) > 1
    document = pdfium.PdfDocument(io.BytesIO(content))
    try:
        width, height = document[0].get_size()
    finally:
        document.close()
    # A4 en puntos PDF: 595 × 842 (con un margen por redondeos de unidades).
    assert abs(width - 595) < 3
    assert abs(height - 842) < 3
