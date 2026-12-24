"""Versiones corregidas y estado de la revisión de una partitura (``services/scores.py``)."""

from datetime import UTC, datetime

import pytest

from services.scores import ScoreError, current_version, save_version, update_review

SCORE = '<?xml version="1.0"?><score-partwise version="4.0"><part id="P1"><measure number="1"/></part></score-partwise>'
EDITED = SCORE.replace('number="1"', 'number="1" width="200"')
NOW = datetime(2026, 12, 7, 18, 0, tzinfo=UTC)
LATER = datetime(2026, 12, 8, 9, 0, tzinfo=UTC)


@pytest.fixture
def sheet(tmp_path):
    (tmp_path / "abc.musicxml").write_text(SCORE, encoding="utf-8")
    return {"type": "omr", "musicxml": "abc.musicxml"}


def test_save_version_creates_a_new_file(sheet, tmp_path):
    version = save_version(sheet, EDITED, str(tmp_path), now=NOW)
    assert version["musicxml"] == "abc.v1.musicxml"
    assert (tmp_path / "abc.v1.musicxml").read_text(encoding="utf-8") == EDITED
    assert current_version(sheet) == 1


def test_save_version_skips_unchanged_text(sheet, tmp_path):
    # Solo se han descartado avisos: no hace falta una versión nueva.
    assert save_version(sheet, SCORE, str(tmp_path)) is None
    assert current_version(sheet) == 0
    save_version(sheet, EDITED, str(tmp_path))
    assert save_version(sheet, EDITED, str(tmp_path)) is None
    assert current_version(sheet) == 1


def test_update_review_keeps_the_first_opening(sheet):
    first = update_review(sheet, {"warnings": 3, "dismissed": []}, now=NOW)
    assert first == {
        "opened_at": NOW.isoformat(),
        "updated_at": NOW.isoformat(),
        "warnings": 3,
        "dismissed": [],
    }
    second = update_review(sheet, {"warnings": 0, "dismissed": ["4:symbols", "2:length", "4:symbols"]}, now=LATER)
    assert second["opened_at"] == NOW.isoformat()
    assert second["updated_at"] == LATER.isoformat()
    assert second["warnings"] == 0
    assert second["dismissed"] == ["2:length", "4:symbols"]
    assert sheet["review"] is second


@pytest.mark.parametrize(
    "data",
    [
        None,
        {},
        {"warnings": -1},
        {"warnings": True},
        {"warnings": "2"},
        {"warnings": 1, "dismissed": "2:length"},
        {"warnings": 1, "dismissed": [3]},
        {"warnings": 1, "dismissed": [""]},
        {"warnings": 1, "dismissed": ["x" * 65]},
    ],
)
def test_update_review_rejects_invalid_data(sheet, data):
    with pytest.raises(ScoreError):
        update_review(sheet, data)
    assert "review" not in sheet
