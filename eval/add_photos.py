"""Da de alta en el conjunto de prueba las fotos de las páginas impresas.

Las fotos se dejan en ``dataset/images/`` con el nombre
``<pieza>-<fuente>-<condición>.<jpg|jpeg|png>``, por ejemplo
``bach-coral-escaner-curvada.jpg``:

- ``pieza``: la de ``dataset/print/<pieza>.pdf`` (``build_pages.py``);
- ``fuente``: ``camara`` (la cámara del móvil) o ``escaner`` (el escáner de la app);
- ``condición``: ``plana``, ``inclinada``, ``poca_luz`` o ``curvada``.

Por cada foto nueva se añade su fila a ``manifest.csv`` y se copia la referencia
de la pieza a ``gt/<id>.musicxml``. Avisa de los nombres que no entiende.

    python eval/add_photos.py
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
from pathlib import Path

from build_pages import add_manifest_row

HERE = Path(__file__).resolve().parent
SOURCES = ("camara", "escaner")
CONDITIONS = ("plana", "inclinada", "poca_luz", "curvada")
NAME = re.compile(rf"^(?P<piece>.+)-(?P<source>{'|'.join(SOURCES)})-(?P<condition>{'|'.join(CONDITIONS)})$")
PHOTO_EXTENSIONS = {".jpg", ".jpeg", ".png"}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dataset", type=Path, default=HERE / "dataset")
    args = parser.parse_args()
    dataset = args.dataset
    pieces = {path.stem for path in (dataset / "references").glob("*.musicxml")}
    added, skipped = 0, 0
    for photo in sorted((dataset / "images").iterdir()):
        if photo.suffix.lower() not in PHOTO_EXTENSIONS:
            continue
        match = NAME.match(photo.stem)
        if not match or match["piece"] not in pieces:
            print(f"{photo.name}: no sigo el nombre (pieza-fuente-condición, piezas: {', '.join(sorted(pieces))})")
            skipped += 1
            continue
        shutil.copy(dataset / "references" / f"{match['piece']}.musicxml", dataset / "gt" / f"{photo.stem}.musicxml")
        add_manifest_row(
            dataset,
            {
                "id": photo.stem,
                "source": match["source"],
                "condition": match["condition"],
                "piece": match["piece"],
                "notes": "",
            },
        )
        added += 1
    print(f"{added} fotos en el manifiesto; {skipped} con un nombre que no entiendo.")


if __name__ == "__main__":
    main()
