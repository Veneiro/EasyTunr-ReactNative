"""Pruebas de la unión de las páginas de un PDF en una sola partitura."""

from xml.etree import ElementTree

import pytest

from services.score_merge import merge_confidence, merge_musicxml

ATTRIBUTES = (
    "<attributes><divisions>{divisions}</divisions><key><fifths>{fifths}</fifths></key>"
    "<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>{clef}</sign><line>2</line></clef></attributes>"
)


def note(step, duration=4):
    return f"<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>{duration}</duration></note>"


def page(*parts, divisions=1, fifths=0, clef="G", first_number=1):
    """Página con una lista de partes; cada parte es una lista de compases (listas de notas)."""
    part_list = "".join(
        f'<score-part id="P{i + 1}"><part-name>Parte {i + 1}</part-name></score-part>' for i in range(len(parts))
    )
    body = ""
    for i, measures in enumerate(parts):
        xml_measures = ""
        for position, notes in enumerate(measures):
            attributes = ATTRIBUTES.format(divisions=divisions, fifths=fifths, clef=clef) if position == 0 else ""
            xml_measures += f'<measure number="{first_number + position}">{attributes}{"".join(notes)}</measure>'
        body += f'<part id="P{i + 1}">{xml_measures}</part>'
    return f'<score-partwise version="4.0"><part-list>{part_list}</part-list>{body}</score-partwise>'


def parse(text):
    return ElementTree.fromstring(text.encode("utf-8"))


def numbers(part):
    return [measure.get("number") for measure in part.findall("measure")]


def test_measures_are_appended_and_renumbered():
    first = page([[note("C")], [note("D")]])
    second = page([[note("E")], [note("F")], [note("G")]])  # el motor vuelve a numerar desde 1
    text, numberings = merge_musicxml([first, second])
    part = parse(text).find("part")
    assert numbers(part) == ["1", "2", "3", "4", "5"]
    assert [m.findtext("note/pitch/step") for m in part.findall("measure")] == list("CDEFG")
    assert numberings == [{"1": "1", "2": "2"}, {"1": "3", "2": "4", "3": "5"}]


def test_repeated_attributes_are_dropped_but_changes_kept():
    first = page([[note("C")]])
    same = page([[note("D")]])
    new_key = page([[note("E")]], fifths=2)
    root = parse(merge_musicxml([first, same, new_key])[0])
    measures = root.find("part").findall("measure")
    assert measures[0].find("attributes/key") is not None
    assert measures[1].find("attributes") is None  # nada cambia: no hay cambio de armadura ni de clave
    attributes = measures[2].find("attributes")
    assert attributes.findtext("key/fifths") == "2"
    assert attributes.find("clef") is None and attributes.find("time") is None


def test_changed_divisions_are_kept():
    first = page([[note("C")]], divisions=1)
    second = page([[note("D", duration=8)]], divisions=2)
    measures = parse(merge_musicxml([first, second])[0]).find("part").findall("measure")
    assert measures[1].findtext("attributes/divisions") == "2"


def test_missing_part_on_a_page_is_filled_with_rests():
    piano = page([[note("C")]], [[note("C")]])
    only_right_hand = page([[note("D"), note("E")]], divisions=2)
    root = parse(merge_musicxml([piano, only_right_hand])[0])
    left = root.findall("part")[1]
    assert numbers(left) == ["1", "2"]
    rest = left.findall("measure")[1]
    assert rest.find("note/rest").get("measure") == "yes"
    # Duración de la mano derecha (8) en sus divisiones (2), que se copian a la parte rellenada.
    assert rest.findtext("note/duration") == "8"
    assert rest.findtext("attributes/divisions") == "2"


def test_extra_part_on_a_later_page_is_added_with_rests_before():
    melody = page([[note("C")], [note("D")]])
    piano = page([[note("E")]], [[note("F")]])
    root = parse(merge_musicxml([melody, piano])[0])
    parts = root.findall("part")
    assert len(parts) == 2
    assert [sp.get("id") for sp in root.iter("score-part")] == ["P1", "P2"]
    assert numbers(parts[1]) == ["1", "2", "3"]
    assert [m.find("note/rest") is not None for m in parts[1].findall("measure")] == [True, True, False]


def test_pickup_measure_keeps_number_zero():
    first = page([[note("C")], [note("D")]], first_number=0)
    text, numberings = merge_musicxml([first, page([[note("E")]])])
    assert numbers(parse(text).find("part")) == ["0", "1", "2"]
    assert numberings[1] == {"1": "2"}


def test_only_partwise_scores_are_merged():
    with pytest.raises(ValueError):
        merge_musicxml(['<score-timewise version="4.0"/>', page([[note("C")]])])


def test_confidence_is_renumbered_with_its_page():
    numberings = [{"1": "1", "2": "2"}, {"1": "3"}]
    confidences = [
        {
            "format": 1,
            "engine": "copisteria",
            "aligned": True,
            "page": {"width": 10, "height": 20},
            "measures": [{"number": "1", "bar": 0.9, "box": [0, 0, 1, 1]}, {"number": "2", "bar": 0.4}],
        },
        {
            "format": 1,
            "engine": "copisteria",
            "aligned": True,
            "page": {"width": 30, "height": 40},
            "measures": [{"number": "1", "bar": 0.5}],
        },
    ]
    merged = merge_confidence(confidences, numberings)
    assert merged["aligned"] is True
    assert merged["pages"] == [{"width": 10, "height": 20}, {"width": 30, "height": 40}]
    assert [(m["number"], m["page"]) for m in merged["measures"]] == [("1", 0), ("2", 0), ("3", 1)]


def test_confidence_of_unaligned_pages_is_left_out():
    numberings = [{"1": "1"}, {"1": "2"}]
    confidences = [
        {"aligned": True, "page": {}, "measures": [{"number": "1"}]},
        {"aligned": False, "page": {}, "measures": [{"number": "1"}]},
    ]
    assert [m["number"] for m in merge_confidence(confidences, numberings)["measures"]] == ["1"]
    assert merge_confidence([confidences[0], None], numberings) is None
