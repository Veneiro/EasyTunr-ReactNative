"""Pruebas de las métricas de notas (``python -m pytest eval``)."""

import io
import sys
import zipfile
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from metrics import compare, lcs_length, parse_score, read_musicxml_text  # noqa: E402


def score(*measures, divisions=2, beats="2/4"):
    """MusicXML de una parte; cada compás es una lista de elementos ya escritos."""
    num, den = beats.split("/")
    body = ""
    for i, content in enumerate(measures):
        attrs = (
            f"<attributes><divisions>{divisions}</divisions>"
            f"<time><beats>{num}</beats><beat-type>{den}</beat-type></time></attributes>"
            if i == 0
            else ""
        )
        body += f'<measure number="{i + 1}">{attrs}{"".join(content)}</measure>'
    return f'<score-partwise><part-list/><part id="P1">{body}</part></score-partwise>'


def n(step, octave=4, dur=2, alter=None, chord=False, voice=1):
    return (
        f"<note>{'<chord/>' if chord else ''}<pitch><step>{step}</step>"
        f"{f'<alter>{alter}</alter>' if alter else ''}<octave>{octave}</octave></pitch>"
        f"<duration>{dur}</duration><voice>{voice}</voice></note>"
    )


def r(dur=2):
    return f"<note><rest/><duration>{dur}</duration></note>"


def test_parse_onsets_chords_and_voices():
    s = parse_score(
        score(
            [n("C"), n("E", chord=True), r(), "<backup><duration>4</duration></backup>", n("C", 3, dur=4, voice=2)],
            [n("D", alter=1, dur=4)],
        )
    )
    assert s.measures == 2
    assert [(n.onset, n.midi, n.duration) for n in s.notes] == [
        (0, 48, 2),
        (0, 60, 1),
        (0, 64, 1),
        (2, 63, 2),
    ]


def test_forward_and_divisions_change():
    s = parse_score(score(["<forward><duration>2</duration></forward>", n("G")], [n("A", dur=8)], divisions=2))
    assert [n.onset for n in s.notes] == [Fraction(1), Fraction(2)]
    assert s.notes[1].duration == 4


def test_identical_scores_score_one():
    text = score([n("C"), n("D")], [n("E", dur=4)])
    result = compare(parse_score(text), parse_score(text))
    assert result["pitch_duration"].f1 == 1.0
    assert result["pitch"].f1 == 1.0


def test_wrong_pitch_and_wrong_duration_are_told_apart():
    reference = parse_score(score([n("C"), n("D")], [n("E", dur=4)]))
    predicted = parse_score(score([n("C"), n("F")], [n("E", dur=2), r(2)]))
    result = compare(predicted, reference)
    assert result["pitch"].matched == 2  # C y E; F en vez de D
    assert result["pitch_duration"].matched == 1  # solo C (E tiene otra duración)
    assert round(result["pitch_duration"].f1, 3) == round(2 * 1 / 6, 3)


def test_a_spurious_barline_does_not_spoil_the_rest():
    """Una barra de más (compás partido con relleno) no descuadra las notas siguientes."""
    reference = parse_score(score([n("C"), n("D")], [n("E"), n("F")], [n("G", dur=4)]))
    predicted = parse_score(
        score(
            [n("C"), "<forward><duration>2</duration></forward>"],
            [n("D"), "<forward><duration>2</duration></forward>"],
            [n("E"), n("F")],
            [n("G", dur=4)],
        )
    )
    result = compare(predicted, reference)
    assert result["pitch_duration"].f1 == 1.0
    assert predicted.measures == 4 and reference.measures == 3


def test_missing_and_extra_notes():
    reference = parse_score(score([n("C"), n("D"), n("E"), n("F")]))
    predicted = parse_score(score([n("C"), n("E"), n("F"), n("G")]))
    result = compare(predicted, reference)["pitch"]
    assert (result.matched, result.precision, result.recall) == (3, 0.75, 0.75)


def test_empty_prediction():
    reference = parse_score(score([n("C")]))
    predicted = parse_score(score([r(4)]))
    result = compare(predicted, reference)["pitch"]
    assert (result.precision, result.recall, result.f1) == (0.0, 0.0, 0.0)


def test_lcs():
    assert lcs_length(list("ABCBDAB"), list("BDCABA")) == 4
    assert lcs_length([], [1]) == 0


def test_reads_compressed_mxl(tmp_path):
    text = score([n("C")])
    path = tmp_path / "s.mxl"
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr(
            "META-INF/container.xml",
            '<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>',
        )
        archive.writestr("score.xml", text)
    path.write_bytes(buffer.getvalue())
    assert read_musicxml_text(path) == text
