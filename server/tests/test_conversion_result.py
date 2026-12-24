"""Resultado que devuelve una conversión terminada (``/conversion_status``)."""

from api.conversions import _completed_result


def test_result_includes_the_key_of_the_new_sheet():
    sheet = {"type": "omr", "musicxml": "abc.musicxml", "filename": "abc.png", "pages": ["abc.p1.png"]}
    assert _completed_result(sheet) == {
        "sheet_key": "abc.musicxml",
        "musicxml_url": "/uploads/conversions/abc.musicxml",
        "skipped_pages": [],
    }


def test_result_lists_skipped_pages():
    sheet = {"type": "omr", "musicxml": "x.musicxml", "skipped_pages": [2]}
    assert _completed_result(sheet)["skipped_pages"] == [2]
