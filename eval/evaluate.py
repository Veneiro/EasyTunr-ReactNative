"""Puntúa las predicciones de cada motor frente a las partituras de referencia.

    python eval/evaluate.py                 # todas las ejecuciones de results/
    python eval/evaluate.py copisteria-2m clarity

Métricas por página y agregadas por ejecución y por condición de la foto:

- **OMR-NED** (musicdiff): distancia de edición entre las dos partituras dividida
  entre el número de símbolos de las dos (0 = idénticas, 1 = nada en común). Es la
  métrica que usa copisteria, así que los números son comparables con los suyos.
  Se agrega como hace musicdiff: suma de ediciones / suma de símbolos (no la media
  de las páginas). Una página que el motor no pudo leer cuenta como partitura vacía.
- **F1 de notas** (``metrics.py``): altura + duración, y solo altura. Agregado
  sumando aciertos y notas de todas las páginas.
- **Compases:** páginas en las que el motor da otro número de compases que la
  referencia (barras de más o de menos).
- **Tiempo** por página (de ``run.json``, escrito por ``predict.py``).

Escribe ``results/<ejecución>/scores.csv`` (una fila por página) y
``results/summary.md`` con las tablas para la memoria.
"""

from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from metrics import compare, load_score, read_musicxml_text  # noqa: E402

EMPTY_SCORE = (
    '<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><part-list>'
    '<score-part id="P1"><part-name/></score-part></part-list><part id="P1"><measure number="1"/></part>'
    "</score-partwise>"
)
# Columnas de la salida de musicdiff (output.csv).
ED_SUFFIX = " OMR-ED"
TOTAL_COLUMNS = {
    "gt numsyms",
    "pred numsyms",
    "total numsyms (in both scores)",
    "OMR-ED (OMR Edit Distance)",
    "OMR-NED (OMR-ED / total numsyms)",
}


def find_file(folder: Path, page_id: str) -> Path | None:
    for extension in (".musicxml", ".xml", ".mxl"):
        if (folder / f"{page_id}{extension}").is_file():
            return folder / f"{page_id}{extension}"
    return None


def read_manifest(dataset: Path) -> list[dict]:
    with open(dataset / "manifest.csv", encoding="utf-8", newline="") as file:
        return [{k: (v or "").strip() for k, v in row.items()} for row in csv.DictReader(file) if row.get("id")]


def omr_ned(pairs: list[tuple[str, Path, Path | None]]) -> dict[str, dict]:
    """OMR-NED de cada página con musicdiff: ``{id: {"ed", "syms", "categories"}}``."""
    from musicdiff import diff_ml_training

    with tempfile.TemporaryDirectory() as tmp:
        pred_dir, gt_dir, out_dir = (Path(tmp) / name for name in ("pred", "gt", "out"))
        for folder in (pred_dir, gt_dir, out_dir):
            folder.mkdir()
        # musicdiff empareja por nombre de archivo: los dos como .musicxml con el id de la página.
        for page_id, gt, pred in pairs:
            (gt_dir / f"{page_id}.musicxml").write_text(read_musicxml_text(gt), encoding="utf-8")
            text = read_musicxml_text(pred) if pred else EMPTY_SCORE
            (pred_dir / f"{page_id}.musicxml").write_text(text, encoding="utf-8")
        _, csv_path = diff_ml_training(str(pred_dir), str(gt_dir), str(out_dir))
        results = {}
        with open(csv_path, encoding="utf-8", newline="") as file:
            for row in csv.DictReader(file, skipinitialspace=True):
                predpath = row.get("predpath") or ""
                first = next(iter(row.values()), "") or ""
                if not predpath or first.startswith("Total") or predpath == "predpath":
                    continue
                page_id = Path(predpath.strip()).stem
                categories = {
                    key[: -len(ED_SUFFIX)]: float(value)
                    for key, value in row.items()
                    if key and key.endswith(ED_SUFFIX) and key not in TOTAL_COLUMNS and value and float(value)
                }
                results[page_id] = {
                    "ed": float(row["OMR-ED (OMR Edit Distance)"]),
                    "syms": float(row["total numsyms (in both scores)"]),
                    "categories": categories,
                }
        return results


def evaluate_run(run_dir: Path, dataset: Path, manifest: list[dict]) -> list[dict]:
    """Una fila por página del conjunto que tiene referencia."""
    run_path = run_dir / "run.json"
    run_info = json.loads(run_path.read_text(encoding="utf-8")) if run_path.is_file() else {}
    pages = []
    for row in manifest:
        gt = find_file(dataset / "gt", row["id"])
        if gt is None:
            print(f"  {row['id']}: sin referencia en gt/ (no se puntúa)")
            continue
        pages.append((row, gt, find_file(run_dir, row["id"])))
    if not pages:
        return []

    ned = omr_ned([(row["id"], gt, pred) for row, gt, pred in pages])
    records = []
    for row, gt, pred in pages:
        reference = load_score(gt)
        predicted = load_score(pred) if pred else None
        notes = compare(predicted, reference) if predicted else None
        info = run_info.get("pages", {}).get(row["id"], {})
        page_ned = ned.get(row["id"], {"ed": 0.0, "syms": 0.0, "categories": {}})
        records.append(
            {
                "id": row["id"],
                "source": row.get("source", ""),
                "condition": row.get("condition", ""),
                "failed": pred is None,
                "seconds": info.get("seconds"),
                "omr_ed": page_ned["ed"],
                "symbols": page_ned["syms"],
                "omr_ned": page_ned["ed"] / page_ned["syms"] if page_ned["syms"] else 0.0,
                "notes_reference": len(reference.notes),
                "notes_predicted": len(predicted.notes) if predicted else 0,
                "matched_pitch_duration": notes["pitch_duration"].matched if notes else 0,
                "matched_pitch": notes["pitch"].matched if notes else 0,
                "f1_pitch_duration": notes["pitch_duration"].f1 if notes else 0.0,
                "f1_pitch": notes["pitch"].f1 if notes else 0.0,
                "measures_reference": reference.measures,
                "measures_predicted": predicted.measures if predicted else 0,
                "categories": page_ned["categories"],
            }
        )
    return records


def aggregate(records: list[dict]) -> dict:
    """Totales de un grupo de páginas (agregando como musicdiff: sumas, no medias)."""
    symbols = sum(r["symbols"] for r in records)
    notes = sum(r["notes_reference"] + r["notes_predicted"] for r in records)
    seconds = [r["seconds"] for r in records if r["seconds"] is not None and not r["failed"]]
    return {
        "pages": len(records),
        "failed": sum(r["failed"] for r in records),
        "omr_ned": sum(r["omr_ed"] for r in records) / symbols if symbols else 0.0,
        "f1_pitch_duration": 2 * sum(r["matched_pitch_duration"] for r in records) / notes if notes else 0.0,
        "f1_pitch": 2 * sum(r["matched_pitch"] for r in records) / notes if notes else 0.0,
        "wrong_measures": sum(r["measures_predicted"] != r["measures_reference"] for r in records),
        "seconds": statistics.median(seconds) if seconds else None,
    }


def write_scores(run_dir: Path, records: list[dict]):
    columns = [key for key in records[0] if key != "categories"]
    with open(run_dir / "scores.csv", "w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(records)


def summary_markdown(results: dict[str, list[dict]]) -> str:
    def row(name, a):
        seconds = f"{a['seconds']:.1f}" if a["seconds"] is not None else "–"
        return (
            f"| {name} | {a['pages']} | {a['failed']} | {a['omr_ned']:.3f} | {a['f1_pitch_duration']:.3f} "
            f"| {a['f1_pitch']:.3f} | {a['wrong_measures']} | {seconds} |"
        )

    header = (
        "| {} | Páginas | Fallos | OMR-NED ↓ | F1 altura+duración ↑ | F1 altura ↑ | Compases mal | Mediana s/página |\n"
        "|---|---|---|---|---|---|---|---|"
    )
    lines = ["# Resultados de la evaluación", "", "Generado por `eval/evaluate.py`.", "", "## Por motor", ""]
    lines.append(header.format("Ejecución"))
    lines += [row(name, aggregate(records)) for name, records in results.items()]

    conditions = sorted({r["condition"] or "—" for records in results.values() for r in records})
    if len(conditions) > 1:
        lines += ["", "## Por condición de la foto", ""]
        for condition in conditions:
            lines += [f"### {condition}", "", header.format("Ejecución")]
            for name, records in results.items():
                group = [r for r in records if (r["condition"] or "—") == condition]
                if group:
                    lines.append(row(name, aggregate(group)))
            lines.append("")

    lines += ["", "## Tipos de error (parte de OMR-ED)", ""]
    for name, records in results.items():
        totals = defaultdict(float)
        for record in records:
            for category, value in record["categories"].items():
                totals[category] += value
        total = sum(totals.values())
        if not total:
            continue
        lines += [f"### {name}", "", "| Tipo | OMR-ED | % |", "|---|---|---|"]
        for category, value in sorted(totals.items(), key=lambda item: -item[1])[:8]:
            lines.append(f"| {category} | {value:.0f} | {100 * value / total:.1f} |")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def main():
    # La consola de Windows no es UTF-8 por defecto (tildes, flechas de las tablas).
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("runs", nargs="*", help="ejecuciones a puntuar (carpetas de results/); por defecto, todas")
    parser.add_argument("--dataset", type=Path, default=HERE / "dataset")
    parser.add_argument("--results", type=Path, default=HERE / "results")
    args = parser.parse_args()

    manifest = read_manifest(args.dataset)
    names = args.runs or sorted(p.name for p in args.results.iterdir() if p.is_dir())
    results = {}
    for name in names:
        print(f"{name}:")
        records = evaluate_run(args.results / name, args.dataset, manifest)
        if records:
            write_scores(args.results / name, records)
            results[name] = records
    if not results:
        sys.exit("No hay nada que puntuar (¿faltan predicciones o referencias?).")
    summary = summary_markdown(results)
    (args.results / "summary.md").write_text(summary, encoding="utf-8")
    print()
    print(summary)


if __name__ == "__main__":
    main()
