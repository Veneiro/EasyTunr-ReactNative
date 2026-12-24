"""Pasa todas las páginas del conjunto de prueba por un motor OMR de la app.

Usa la misma conversión que el servidor (``convert_image_to_musicxml``: rotación
EXIF, tamaño máximo, PDF tal cual), así que mide lo que obtiene el usuario. Se
ejecuta dentro del contenedor del servidor, que es donde están los motores:

    docker compose run --rm -v ./eval:/eval -e OMR_ENGINE=copisteria \\
        -e OMR_COPISTERIA_DETECTOR=2m server python /eval/predict.py --name copisteria-2m

Escribe ``results/<name>/<id>.musicxml`` (o ``.mxl``) por página y
``results/<name>/run.json`` con el motor, el tiempo de cada página y los fallos.
Las páginas ya convertidas se saltan (se puede interrumpir y seguir); ``--force``
las repite.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import shutil
import sys
import tempfile
import time
import traceback
from datetime import UTC, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".pdf")


def add_server_to_path():
    """Hace importable el código del servidor (``/app`` en Docker o ``server/`` del repo)."""
    for candidate in (os.getenv("EASYTUNR_SERVER"), "/app", HERE.parent / "server"):
        if candidate and (Path(candidate) / "omr").is_dir():
            sys.path.insert(0, str(candidate))
            return
    sys.exit("No se encuentra el código del servidor (define EASYTUNR_SERVER).")


def read_manifest(dataset: Path) -> list[dict]:
    with open(dataset / "manifest.csv", encoding="utf-8", newline="") as file:
        return [row for row in csv.DictReader(file) if row.get("id", "").strip()]


def find_image(dataset: Path, page_id: str) -> Path | None:
    """Imagen de la página; la extensión puede venir en mayúsculas (``.JPG`` de algunos móviles)."""
    for path in sorted((dataset / "images").glob(f"{page_id}.*")):
        if path.stem == page_id and path.suffix.lower() in IMAGE_EXTENSIONS:
            return path
    return None


def existing_prediction(out: Path, page_id: str) -> Path | None:
    for extension in (".musicxml", ".mxl"):
        if (out / f"{page_id}{extension}").is_file():
            return out / f"{page_id}{extension}"
    return None


def main():
    # La consola de Windows no es UTF-8 por defecto (tildes, flechas de las tablas).
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--name", required=True, help="nombre de la ejecución (carpeta en results/)")
    parser.add_argument("--engine", help="motor (copisteria o clarity); por defecto, OMR_ENGINE")
    parser.add_argument("--preprocess", action="store_true", help="corregir las fotos con OpenCV antes del OMR")
    parser.add_argument("--dataset", type=Path, default=HERE / "dataset")
    parser.add_argument("--results", type=Path, default=HERE / "results")
    parser.add_argument("--only", nargs="*", help="solo estas páginas (ids)")
    parser.add_argument("--force", action="store_true", help="repetir las páginas ya convertidas")
    args = parser.parse_args()

    add_server_to_path()
    from omr import create_engine
    from services.image_conversion import convert_image_to_musicxml

    engine = create_engine(args.engine)
    out = args.results / args.name
    out.mkdir(parents=True, exist_ok=True)
    run_path = out / "run.json"
    run = json.loads(run_path.read_text(encoding="utf-8")) if run_path.is_file() else {"pages": {}}
    run.update(
        {
            "name": args.name,
            "engine": engine.name,
            "detector": os.getenv("OMR_COPISTERIA_DETECTOR") if engine.name == "copisteria" else None,
            "device": os.getenv("OMR_DEVICE", "auto"),
            "preprocess": args.preprocess,
        }
    )

    rows = read_manifest(args.dataset)
    if args.only:
        rows = [row for row in rows if row["id"] in args.only]
    for index, row in enumerate(rows, start=1):
        page_id = row["id"].strip()
        image = find_image(args.dataset, page_id)
        prefix = f"[{index}/{len(rows)}] {page_id}"
        if image is None:
            print(f"{prefix}: no hay imagen en images/ (se salta)")
            continue
        previous = existing_prediction(out, page_id)
        if previous and not args.force:
            print(f"{prefix}: ya convertida")
            continue
        if previous:
            previous.unlink()
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / f"page{image.suffix.lower()}"
            shutil.copy(image, source)
            started = time.perf_counter()
            try:
                fields = convert_image_to_musicxml(
                    str(source), str(Path(tmp) / "out"), engine, preprocess=args.preprocess
                )
                seconds = time.perf_counter() - started
                produced = Path(tmp) / "out" / fields["musicxml"]
                shutil.move(produced, out / f"{page_id}{produced.suffix}")
                run["pages"][page_id] = {"ok": True, "seconds": round(seconds, 2)}
                print(f"{prefix}: {seconds:.1f} s")
            except Exception as error:  # noqa: BLE001 (una página que falla no para el resto)
                seconds = time.perf_counter() - started
                run["pages"][page_id] = {
                    "ok": False,
                    "seconds": round(seconds, 2),
                    "error": f"{error}\n{traceback.format_exc(limit=3)}"[-800:],
                }
                print(f"{prefix}: FALLO ({error})")
        run["updated_at"] = datetime.now(UTC).isoformat()
        run_path.write_text(json.dumps(run, indent=2, ensure_ascii=False), encoding="utf-8")

    failed = sum(1 for page in run["pages"].values() if not page["ok"])
    print(f"Hecho: {len(run['pages'])} páginas en {out} ({failed} fallos).")


if __name__ == "__main__":
    main()
