"""Conversión de un PDF de varias páginas con un motor falso (sin modelos OMR)."""

import json
import os

import pytest
from PIL import Image

from omr import OMREngine, OMRError, OMRResult
from services import ConversionError
from services.image_conversion import MAX_PAGES, convert_image_to_musicxml
from services.scores import read_musicxml

MEASURE = (
    '<measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key>'
    "<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>"
    "<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>4</duration></note></measure>"
)
SCORE = (
    '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>P</part-name></score-part>'
    '</part-list><part id="P1">{measure}</part></score-partwise>'
)


class FakeEngine(OMREngine):
    """Motor que «lee» una nota por página (C, D, E…) y falla en las páginas indicadas."""

    name = "fake"

    def __init__(self, failing=(), confidence=True):
        self.failing = set(failing)
        self.confidence = confidence
        self.calls = []

    def transcribe(self, input_path):
        self.calls.append(input_path)
        page = len(self.calls)
        if page in self.failing:
            raise OMRError("No se detectó ningún pentagrama.")
        base = os.path.splitext(input_path)[0]
        result = OMRResult(musicxml_path=f"{base}.musicxml")
        with open(result.musicxml_path, "w", encoding="utf-8") as file:
            file.write(SCORE.format(measure=MEASURE.format(step="CDEFGAB"[page - 1])))
        if self.confidence:
            result.extras["confidence"] = f"{base}.confidence.json"
            with open(result.extras["confidence"], "w", encoding="utf-8") as file:
                json.dump({"format": 1, "aligned": True, "page": {"width": page}, "measures": [{"number": "1"}]}, file)
        return result


def make_pdf(path, pages):
    images = [Image.new("RGB", (200, 280), "white") for _ in range(pages)]
    images[0].save(path, save_all=True, append_images=images[1:])
    return str(path)


def test_each_page_is_transcribed_and_merged(tmp_path):
    progress = []
    engine = FakeEngine()
    out = tmp_path / "out"
    sheet = convert_image_to_musicxml(
        make_pdf(tmp_path / "doc.pdf", 3), str(out), engine, on_progress=lambda *step: progress.append(step)
    )
    assert progress == [(0, 3), (1, 3), (2, 3)]
    assert sheet["pages"] == ["doc.p1.png", "doc.p2.png", "doc.p3.png"]
    assert "skipped_pages" not in sheet
    musicxml = read_musicxml(out / sheet["musicxml"])
    assert musicxml.count("<measure") == 3 and "<step>E</step>" in musicxml
    with open(out / sheet["confidence"], encoding="utf-8") as file:
        confidence = json.load(file)
    assert [(m["number"], m["page"]) for m in confidence["measures"]] == [("1", 0), ("2", 1), ("3", 2)]
    assert confidence["pages"] == [{"width": 1}, {"width": 2}, {"width": 3}]
    # Solo quedan los archivos de la partitura: los intermedios de cada página se borran.
    assert sorted(os.listdir(out)) == sorted([*sheet["pages"], sheet["musicxml"], sheet["confidence"], sheet["omr"]])


def test_unreadable_pages_are_skipped(tmp_path):
    out = tmp_path / "out"
    sheet = convert_image_to_musicxml(make_pdf(tmp_path / "doc.pdf", 3), str(out), FakeEngine(failing={1}))
    assert sheet["skipped_pages"] == [1]
    assert sheet["pages"] == ["doc.p2.png", "doc.p3.png"]
    assert not (out / "doc.p1.png").exists()
    assert read_musicxml(out / sheet["musicxml"]).count("<measure") == 2


def test_all_pages_unreadable_fails(tmp_path):
    with pytest.raises(ConversionError, match="ninguna página"):
        convert_image_to_musicxml(make_pdf(tmp_path / "doc.pdf", 2), str(tmp_path), FakeEngine(failing={1, 2}))


def test_single_page_error_is_reported_as_is(tmp_path):
    with pytest.raises(OMRError, match="pentagrama"):
        convert_image_to_musicxml(make_pdf(tmp_path / "doc.pdf", 1), str(tmp_path), FakeEngine(failing={1}))


def test_engine_without_confidence(tmp_path):
    out = tmp_path / "out"
    sheet = convert_image_to_musicxml(make_pdf(tmp_path / "doc.pdf", 2), str(out), FakeEngine(confidence=False))
    assert "confidence" not in sheet and len(sheet["pages"]) == 2


def test_too_many_pages_is_refused_before_converting(tmp_path):
    engine = FakeEngine()
    with pytest.raises(ConversionError, match="como máximo"):
        convert_image_to_musicxml(make_pdf(tmp_path / "doc.pdf", MAX_PAGES + 1), str(tmp_path), engine)
    assert engine.calls == []


def test_broken_pdf(tmp_path):
    broken = tmp_path / "doc.pdf"
    broken.write_bytes(b"esto no es un PDF")
    with pytest.raises(ConversionError, match="No se pudo abrir"):
        convert_image_to_musicxml(str(broken), str(tmp_path), FakeEngine())


def make_photos(folder, count):
    folder.mkdir(exist_ok=True)
    paths = []
    for index in range(count):
        path = folder / f"foto{index}.jpg"
        Image.new("RGB", (200, 280), "white").save(path)
        paths.append(str(path))
    return paths


def test_several_photos_are_pages_of_one_score(tmp_path):
    uploads, out = tmp_path / "uploads", tmp_path / "out"
    progress = []
    sheet = convert_image_to_musicxml(
        make_photos(uploads, 2), str(out), FakeEngine(), on_progress=lambda *step: progress.append(step)
    )
    assert progress == [(0, 2), (1, 2)]
    assert sheet["filename"] == "foto0.png"
    assert sheet["pages"] == ["foto0.p1.png", "foto0.p2.png"]
    # Solo queda la primera foto (normalizada) como original; las páginas están en conversions.
    assert os.listdir(uploads) == ["foto0.png"]
    assert read_musicxml(out / sheet["musicxml"]).count("<measure") == 2


def test_a_list_with_one_photo_is_a_normal_image(tmp_path):
    sheet = convert_image_to_musicxml(make_photos(tmp_path / "uploads", 1), str(tmp_path / "out"), FakeEngine())
    assert "pages" not in sheet


def test_failed_photos_leave_no_files(tmp_path):
    uploads, out = tmp_path / "uploads", tmp_path / "out"
    with pytest.raises(ConversionError):
        convert_image_to_musicxml(make_photos(uploads, 2), str(out), FakeEngine(failing={1, 2}))
    assert os.listdir(uploads) == [] and os.listdir(out) == []
