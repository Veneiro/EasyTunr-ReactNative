"""Preprocesado de fotos con páginas dibujadas y deformadas a propósito."""

import json

import cv2
import numpy as np
import pytest
from PIL import Image
from test_pdf_conversion import FakeEngine

from services import image_conversion
from services.image_conversion import convert_image_to_musicxml
from services.image_preprocess import find_page, preprocess_photo, staff_angle

WIDTH, HEIGHT = 1240, 1754  # A4 a 150 ppp


def draw_page():
    """Hoja blanca con ocho pentagramas y notas."""
    page = np.full((HEIGHT, WIDTH, 3), 250, np.uint8)
    for staff in range(8):
        top = 160 + staff * 190
        for line in range(5):
            cv2.line(page, (100, top + line * 14), (WIDTH - 100, top + line * 14), (20, 20, 20), 2)
        for x in range(180, WIDTH - 120, 90):
            cv2.ellipse(page, (x, top + 28), (10, 7), -20, 0, 360, (20, 20, 20), -1)
            cv2.line(page, (x + 9, top + 26), (x + 9, top - 20), (20, 20, 20), 2)
    return page


def photograph(page, corners, size=(1700, 2200), table=60):
    """Hoja vista en perspectiva sobre una mesa oscura."""
    source = np.float32([[0, 0], [WIDTH, 0], [WIDTH, HEIGHT], [0, HEIGHT]])
    matrix = cv2.getPerspectiveTransform(source, np.float32(corners))
    return cv2.warpPerspective(page, matrix, size, borderValue=(table, table, table))


def rotate(page, degrees):
    """Gira la hoja en sentido horario sin cambiar el tamaño."""
    matrix = cv2.getRotationMatrix2D((WIDTH / 2, HEIGHT / 2), -degrees, 1)
    return cv2.warpAffine(page, matrix, (WIDTH, HEIGHT), borderValue=(250, 250, 250))


def shade(page, darkest=0.35):
    """Sombra: de poca luz a la izquierda a luz normal a la derecha."""
    light = np.linspace(darkest, 0.95, page.shape[1])[None, :, None]
    return (page * light).astype(np.uint8)


def run(pixels):
    result, steps = preprocess_photo(Image.fromarray(pixels))
    return np.asarray(result), steps


TILTED = [[260, 220], [1390, 300], [1560, 2010], [120, 1900]]


def test_a_clean_page_is_left_untouched():
    page = draw_page()
    result, steps = run(page)
    assert steps == []
    assert np.array_equal(result, page)


def test_finds_the_corners_of_the_page():
    corners = find_page(photograph(draw_page(), TILTED))
    assert np.abs(corners - np.float32(TILTED)).max() < 12


def test_a_tilted_page_is_cropped_and_straightened():
    result, steps = run(photograph(draw_page(), TILTED))
    assert steps[0] == "perspective"
    assert abs(staff_angle(result)) < 0.3
    # Queda la hoja, sin la mesa: el borde es papel.
    assert np.median(result[:, 5:15]) > 230
    assert np.median(result[:, -15:-5]) > 230


def test_a_page_cut_by_the_photo_is_not_cropped():
    photo = photograph(draw_page(), [[260, -200], [1390, -150], [1500, 1900], [150, 1850]])
    assert find_page(photo) is None


@pytest.mark.parametrize("darkest", [0.3, 0.5, 0.8])
def test_a_shadow_is_not_taken_for_the_edge_of_the_page(darkest):
    """O encuentra la hoja entera o no recorta, pero nunca corta música."""
    photo = shade(photograph(draw_page(), TILTED), darkest)
    corners = find_page(photo)
    assert corners is None or np.abs(corners - np.float32(TILTED)).max() < 15


@pytest.mark.parametrize("degrees", [-6, -1.5, 2, 9])
def test_deskews_by_the_staff_lines(degrees):
    page = rotate(draw_page(), degrees)
    assert staff_angle(page) == pytest.approx(degrees, abs=0.3)
    result, steps = run(page)
    assert steps == ["deskew"]
    assert abs(staff_angle(result)) < 0.3


def test_evens_out_shadows():
    result, steps = run(shade(draw_page()))
    assert steps == ["lighting"]
    paper = result[60:120, 20:-20]  # franja sin tinta, de la sombra a la luz
    assert paper.min() > 235
    # Las líneas siguen siendo oscuras también en la zona clara y en la oscura.
    assert result[150:230, 110:170].min() < 60
    assert result[150:230, -170:-110].min() < 60


def test_a_photo_without_a_score_does_not_fail():
    noise = np.random.default_rng(1).integers(0, 255, (600, 800, 3), dtype=np.uint8)
    result, _ = run(noise)
    assert result.size


def test_a_failing_step_is_skipped(monkeypatch):
    def broken(_):
        raise cv2.error("fallo")

    monkeypatch.setattr("services.image_preprocess.deskew", broken)
    _, steps = run(shade(draw_page()))
    assert steps == ["lighting"]


# ---------------------------------------------------------------- en la conversión


def convert(tmp_path, count=1, **options):
    paths = []
    for index in range(count):
        path = tmp_path / f"foto{index}.png"
        Image.fromarray(shade(draw_page())).save(path)
        paths.append(str(path))
    out = tmp_path / "out"
    fields = convert_image_to_musicxml(paths if count > 1 else paths[0], str(out), FakeEngine(), **options)
    metadata = json.loads((out / fields["omr"]).read_text(encoding="utf-8"))
    return fields, metadata


def test_conversion_records_the_steps_and_keeps_the_corrected_image(tmp_path):
    fields, metadata = convert(tmp_path, preprocess=True)
    assert metadata["preprocessing"] == [["lighting"]]
    assert "preprocessing" not in fields
    with Image.open(tmp_path / fields["filename"]) as image:
        assert np.asarray(image)[60:120, 20:-20].min() > 235


def test_every_photo_of_a_score_is_preprocessed(tmp_path):
    _, metadata = convert(tmp_path, count=2, preprocess=True)
    assert metadata["preprocessing"] == [["lighting"], ["lighting"]]


def test_preprocessing_is_off_by_default(tmp_path, monkeypatch):
    monkeypatch.setattr(image_conversion, "preprocess_photo", lambda _: pytest.fail("no debería llamarse"))
    _, metadata = convert(tmp_path)
    assert metadata["preprocessing"] == [[]]
