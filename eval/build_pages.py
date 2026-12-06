"""Genera las páginas del conjunto de prueba a partir de obras de dominio público.

Cada página es un fragmento de una obra del corpus de music21 que cabe en una
hoja. Se maqueta con MuseScore y se exportan:

- ``dataset/print/<pieza>.pdf``: la página para imprimir y fotografiar;
- ``dataset/references/<pieza>.musicxml``: su referencia. Es el MusicXML que
  exporta el propio MuseScore, así que coincide exactamente con lo impreso;
- la página en PDF limpio como una entrada más del conjunto
  (``images/<pieza>-pdf-limpio.pdf`` + ``gt/`` + fila en ``manifest.csv``).

Las fotos de las páginas impresas se añaden después con ``add_photos.py``.

    python eval/build_pages.py [--musescore "C:/Program Files/MuseScore 4/bin/MuseScore4.exe"]
"""

from __future__ import annotations

import argparse
import csv
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_MUSESCORE = r"C:\Program Files\MuseScore 4\bin\MuseScore4.exe"

# Material variado y cercano al uso real: particellas de una voz en clave de fa
# (como la de tuba) y de sol, un coral a cuatro voces y dos obras de piano.
# (pieza, archivo del corpus de music21, parte (None = todas), último compás que se intenta, título, autor)
PIECES = [
    ("beethoven-chelo", "beethoven/opus18no1/movement1.mxl", 3, 62, "Cuarteto op. 18 n.º 1, I · Chelo", "Beethoven"),
    ("mozart-violin", "mozart/k155/movement1.mxl", 0, 42, "Cuarteto K. 155, I · Violín I", "Mozart"),
    ("bach-coral", "bach/bwv66.6.mxl", None, 40, "Coral BWV 66.6", "J. S. Bach"),
    ("joplin-piano", "joplin/maple_leaf_rag.mxl", None, 15, "Maple Leaf Rag", "Scott Joplin"),
    ("schumann-piano", "schumann_clara/polonaise_op1n1.mxl", None, 16, "Polonesa op. 1 n.º 1", "Clara Schumann"),
]


def excerpt(corpus_path: str, part: int | None, last: int, title: str, composer: str):
    """Compases 1..``last`` de la obra (de una parte o de todas), sin letra y con título propio."""
    from music21 import corpus, metadata, stream

    score = corpus.parse(corpus_path)
    if part is not None:
        single = stream.Score()
        single.insert(0, score.parts[part])
        score = single
    score = score.measures(0, last)
    for note in score.recurse().notesAndRests:
        note.lyrics = []
    score.metadata = metadata.Metadata(title=title, composer=composer)
    return score


def musescore(executable: str, source: Path, target: Path):
    """Convierte con MuseScore (formato según la extensión de ``target``)."""
    result = subprocess.run([executable, "-o", str(target), str(source)], capture_output=True, text=True, timeout=180)
    if result.returncode != 0:
        raise RuntimeError(f"MuseScore falló con {source.name}: {result.stderr[-500:]}")


def page_count(executable: str, source: Path, tmp: Path) -> int:
    """Páginas que ocupa la partitura en MuseScore (exporta PNG: una imagen por página)."""
    for old in tmp.glob("pages*.png"):
        old.unlink()
    musescore(executable, source, tmp / "pages.png")
    return len(list(tmp.glob("pages*.png")))


def build_piece(executable: str, dataset: Path, piece: str, corpus_path: str, part, last: int, title, composer):
    """Maqueta la pieza en una página. Devuelve el número de compases que caben."""
    with tempfile.TemporaryDirectory() as tmp_name:
        tmp = Path(tmp_name)
        source = tmp / "excerpt.musicxml"
        # Se acorta el fragmento hasta que cabe en una página.
        while True:
            score = excerpt(corpus_path, part, last, title, composer)
            score.write("musicxml", fp=str(source))
            pages = page_count(executable, source, tmp)
            if pages <= 1 or last <= 4:
                break
            last = max(4, int(last * 0.85))
        musescore(executable, source, dataset / "references" / f"{piece}.musicxml")
        musescore(executable, source, dataset / "print" / f"{piece}.pdf")
    measures = len(score.parts[0].getElementsByClass("Measure"))
    print(f"{piece}: {measures} compases")
    return measures


def add_clean_pdf(dataset: Path, piece: str, notes: str):
    """La página en PDF limpio como entrada del conjunto (y su fila en el manifiesto)."""
    page_id = f"{piece}-pdf-limpio"
    shutil.copy(dataset / "print" / f"{piece}.pdf", dataset / "images" / f"{page_id}.pdf")
    shutil.copy(dataset / "references" / f"{piece}.musicxml", dataset / "gt" / f"{page_id}.musicxml")
    add_manifest_row(dataset, {"id": page_id, "source": "pdf", "condition": "limpio", "piece": piece, "notes": notes})


def add_manifest_row(dataset: Path, row: dict):
    """Añade (o sustituye) la fila ``row["id"]`` del manifiesto."""
    path = dataset / "manifest.csv"
    fields = ["id", "source", "condition", "piece", "notes"]
    rows = []
    if path.is_file():
        with open(path, encoding="utf-8", newline="") as file:
            rows = [r for r in csv.DictReader(file) if r.get("id") and r["id"] != row["id"]]
    rows.append(row)
    rows.sort(key=lambda r: r["id"])
    with open(path, "w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--musescore", default=os.getenv("MUSESCORE", DEFAULT_MUSESCORE))
    parser.add_argument("--dataset", type=Path, default=HERE / "dataset")
    args = parser.parse_args()
    if not Path(args.musescore).is_file():
        sys.exit(f"No se encuentra MuseScore en {args.musescore} (usa --musescore o MUSESCORE).")
    for folder in ("print", "references", "images", "gt"):
        (args.dataset / folder).mkdir(parents=True, exist_ok=True)
    for piece, corpus_path, part, last, title, composer in PIECES:
        measures = build_piece(args.musescore, args.dataset, piece, corpus_path, part, last, title, composer)
        add_clean_pdf(args.dataset, piece, f"{composer}, {title}: {measures} compases (corpus de music21)")


if __name__ == "__main__":
    main()
