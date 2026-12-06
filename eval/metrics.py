"""Métricas propias de precisión de notas entre un MusicXML predicho y su referencia.

Complementan a OMR-NED (musicdiff, ver ``evaluate.py``) con una medida fácil de
interpretar: qué parte de las notas de la referencia ha acertado el motor.

Cada partitura se reduce a la secuencia de sus notas ordenadas por momento de
inicio y altura, juntando todas las partes, pentagramas y voces. Así el
resultado no depende de cómo reparta cada motor las voces o los pentagramas. Las
dos secuencias se alinean con la subsecuencia común más larga (LCS), en vez de
comparar compás a compás. Una barra de compás de más o de menos (el error típico
del OMR) descuadraría todos los compases siguientes, pero no cambia el orden de
las notas.

- **F1 de altura + duración:** una nota acierta si coinciden su altura MIDI y su
  duración en negras.
- **F1 de altura:** solo la altura (separa los errores de ritmo de los de nota).
"""

from __future__ import annotations

import io
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

SEMITONES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


@dataclass(frozen=True)
class Note:
    """Nota de la partitura: inicio y duración en negras, altura MIDI."""

    onset: Fraction
    duration: Fraction
    midi: int


@dataclass
class Score:
    """Notas de una partitura y su número de compases."""

    notes: list[Note]
    measures: int


@dataclass
class Match:
    """Resultado de comparar dos secuencias de notas."""

    matched: int
    predicted: int
    reference: int

    @property
    def precision(self) -> float:
        return self.matched / self.predicted if self.predicted else 0.0

    @property
    def recall(self) -> float:
        return self.matched / self.reference if self.reference else 0.0

    @property
    def f1(self) -> float:
        total = self.predicted + self.reference
        return 2 * self.matched / total if total else 1.0


def read_musicxml_text(path: str | Path) -> str:
    """Texto MusicXML de un ``.musicxml``/``.xml`` o de un ``.mxl`` (ZIP)."""
    data = Path(path).read_bytes()
    if data[:2] != b"PK":
        return data.decode("utf-8")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()
        try:
            container = ET.fromstring(archive.read("META-INF/container.xml"))
            rootfile = next(el.get("full-path") for el in container.iter() if el.tag.endswith("rootfile"))
        except (KeyError, StopIteration, ET.ParseError):
            rootfile = next(n for n in names if not n.startswith("META-INF/") and n.endswith((".xml", ".musicxml")))
        return archive.read(rootfile).decode("utf-8")


def parse_score(text: str) -> Score:
    """Notas (sin silencios ni notas de adorno) y compases de un MusicXML ``score-partwise``."""
    root = ET.fromstring(text)
    notes: list[Note] = []
    measures = 0
    for part_index, part in enumerate(root.findall("part")):
        divisions = Fraction(1)
        start = Fraction(0)  # inicio del compás en negras
        part_measures = part.findall("measure")
        if part_index == 0:
            measures = len(part_measures)
        for measure in part_measures:
            position = Fraction(0)
            longest = Fraction(0)
            last_onset = Fraction(0)
            for el in measure:
                if el.tag == "attributes" and el.findtext("divisions"):
                    divisions = Fraction(el.findtext("divisions"))
                    continue
                duration = Fraction(el.findtext("duration") or 0) / divisions
                if el.tag == "backup":
                    position -= duration
                elif el.tag == "forward":
                    position += duration
                elif el.tag == "note":
                    if el.find("grace") is not None:
                        continue
                    chord = el.find("chord") is not None
                    onset = last_onset if chord else position
                    pitch = el.find("pitch")
                    if pitch is not None:
                        midi = (
                            (int(pitch.findtext("octave")) + 1) * 12
                            + SEMITONES[pitch.findtext("step").strip()]
                            + round(float(pitch.findtext("alter") or 0))
                        )
                        notes.append(Note(start + onset, duration, midi))
                    if not chord:
                        last_onset = position
                        position += duration
                longest = max(longest, position)
            start += longest
    notes.sort(key=lambda n: (n.onset, n.midi))
    return Score(notes, measures)


def load_score(path: str | Path) -> Score:
    return parse_score(read_musicxml_text(path))


def lcs_length(a: list, b: list) -> int:
    """Longitud de la subsecuencia común más larga (programación dinámica, memoria O(len(b)))."""
    if not a or not b:
        return 0
    previous = [0] * (len(b) + 1)
    for x in a:
        current = [0]
        for j, y in enumerate(b, start=1):
            current.append(previous[j - 1] + 1 if x == y else max(previous[j], current[j - 1]))
        previous = current
    return previous[-1]


def compare(predicted: Score, reference: Score) -> dict[str, Match]:
    """F1 de altura + duración (``"pitch_duration"``) y de altura (``"pitch"``)."""
    pred_pd = [(n.midi, n.duration) for n in predicted.notes]
    ref_pd = [(n.midi, n.duration) for n in reference.notes]
    pred_p = [n.midi for n in predicted.notes]
    ref_p = [n.midi for n in reference.notes]
    total = (len(predicted.notes), len(reference.notes))
    return {
        "pitch_duration": Match(lcs_length(pred_pd, ref_pd), *total),
        "pitch": Match(lcs_length(pred_p, ref_p), *total),
    }
