"""Ejecuta copisteria sobre una página y exporta además la confianza por compás.

Se ejecuta como subproceso con el Python de copisteria y con su repo como
directorio de trabajo (lo lanza ``CopisteriaEngine``)::

    python copisteria_runner.py page.png --out out --detector 2m --device cpu

Escribe en ``out/`` lo mismo que ``python -m copisteria.pipeline`` (salvo el visor
HTML): ``page.musicxml`` y ``page.reading.json``, y además ``page.confidence.json``.

¿Por qué hace falta? ``reading.json`` da la confianza de cada símbolo, pero no a
qué compás del MusicXML pertenece; copisteria lo sabe (pentagrama y barra de cada
símbolo) y aquí se traduce a número de compás para que el editor pueda resaltar
los compases dudosos. Usa la API interna de copisteria (``run_page`` y
``write.write``) de la versión fijada en el Dockerfile: si se actualiza
copisteria hay que revisar este archivo.
"""

import argparse
import json
import os
import sys
import xml.etree.ElementTree as ElementTree
from pathlib import Path

# 2: añade la caja de cada compás (``box``) y el tamaño de la página (``page``).
CONFIDENCE_FORMAT = 2


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("page")
    parser.add_argument("--out", required=True)
    parser.add_argument("--detector", default="2m")
    parser.add_argument("--device", default="cpu")
    args = parser.parse_args(argv)

    # copisteria lee el detector de esta variable al importarse/cargar los pesos.
    os.environ["COPISTERIA_DETECTOR"] = args.detector
    # La carpeta de este script (server/omr) tiene un copisteria.py propio que
    # taparía el paquete real: se quita de la ruta de importación.
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path[:] = [entry for entry in sys.path if os.path.abspath(entry or os.curdir) != here]
    from copisteria import read, write
    from copisteria.paths import EVIDENCE
    from copisteria.pipeline import inputs
    from copisteria.revise import read_revised
    from PIL import Image

    png = Path(args.page)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    # Igual que copisteria.pipeline.run_page, pero conservando la lectura (rd) para exportar los compases.
    model = read.load_model(str(EVIDENCE), args.device)
    dets, cands, feats = inputs(png, model)
    image = Image.open(png).convert("L")
    rd = read_revised(dets, image.width, image.height, model, device=args.device, image=image, cands=cands, feats=feats)
    musicxml = write.write(rd, image=image)

    (out / f"{png.stem}.musicxml").write_text(musicxml, encoding="utf-8")
    (out / f"{png.stem}.reading.json").write_text(
        json.dumps(
            {
                "tokens": {str(k): v for k, v in rd.tok.items()},
                "changes": read.changes(rd),
                "staves": len(rd.layout.staves),
                "systems": len(rd.layout.systems),
            },
            default=str,
        ),
        encoding="utf-8",
    )
    confidence = measure_confidence(rd, musicxml, image.size)
    (out / f"{png.stem}.confidence.json").write_text(json.dumps(confidence), encoding="utf-8")
    print(json.dumps({"measures": len(confidence["measures"]), "aligned": confidence["aligned"]}), flush=True)


def measure_confidence(rd, musicxml, page_size):
    """Confianza por compás del MusicXML a partir de la lectura de copisteria.

    Por cada compás: la confianza de su barra (``bar``: probabilidad de que la
    caja de compás sea real; las barras falsas parten un compás en dos), su caja
    en la página (``box``: ``[x0, y0, x1, y1]`` en píxeles de ``page``, que abarca
    todos sus pentagramas) y los símbolos que contiene con su confianza (``min``
    de la de existir y la de clase).
    """
    layout = rd.layout
    # Mismo orden que copisteria.write: un compás por (sistema, columna).
    columns = []
    for system_index, system in enumerate(layout.systems):
        count = 1 + max((max(column) for column in system.columns if column), default=-1)
        columns += [(system_index, column) for column in range(count)]
    column_index = {key: index for index, key in enumerate(columns)}

    numbers, aligned = _measure_numbers(musicxml, len(columns))
    measures = [{"number": number, "bar": None, "box": None, "symbols": []} for number in numbers]

    def measure_of(staff, bar):
        st = layout.staves[staff]
        index = column_index.get((st.system, layout.column(staff, bar)))
        return measures[index] if index is not None and index < len(measures) else None

    measure_syms = set()
    for staff_index, staff in enumerate(layout.staves):
        for bar, sym_index in enumerate(staff.bars):
            measure_syms.add(sym_index)
            measure = measure_of(staff_index, bar)
            if measure is None:
                continue
            box = [round(float(v), 1) for v in layout.bar_box(staff_index, bar)]
            if measure["box"] is None:
                measure["box"] = box
            else:
                old = measure["box"]
                measure["box"] = [min(old[0], box[0]), min(old[1], box[1]), max(old[2], box[2]), max(old[3], box[3])]
            token = rd.tok.get(sym_index)
            if token is None:
                continue
            p = round(float(token["real"]["p"]), 4)
            # Si el compás abarca varios pentagramas, cuenta la barra más dudosa.
            measure["bar"] = p if measure["bar"] is None else min(measure["bar"], p)

    for sym in layout.syms:
        token = rd.tok.get(sym.i)
        if token is None or sym.i in measure_syms or sym.staff < 0 or sym.bar < 0:
            continue
        real = float(token["real"]["p"])
        if real < 0.5:  # copisteria lo descarta: no está en el MusicXML
            continue
        measure = measure_of(sym.staff, sym.bar)
        if measure is None:
            continue
        cls_p = float(token.get("cls", {}).get("p", 1.0))
        measure["symbols"].append(
            {"cls": sym.cls, "p": round(min(real, cls_p), 4), "box": [round(v, 1) for v in sym.box]}
        )

    return {
        "format": CONFIDENCE_FORMAT,
        "engine": "copisteria",
        "aligned": aligned,
        "page": {"width": page_size[0], "height": page_size[1]},
        "measures": measures,
    }


def _measure_numbers(musicxml, column_count):
    """Número (atributo ``number``) del compás del MusicXML que corresponde a cada columna.

    copisteria escribe un compás por columna, salvo los silencios de varios
    compases (``multiple-rest`` N), que se expanden en N compases. ``aligned`` es
    falso si las cuentas no cuadran (entonces el editor no debe resaltar nada).
    """
    root = ElementTree.fromstring(musicxml.encode("utf-8"))
    part = root.find("part")
    elements = part.findall("measure") if part is not None else []
    numbers = []
    index = 0
    while index < len(elements):
        measure = elements[index]
        numbers.append(measure.get("number"))
        multirest = measure.find("attributes/measure-style/multiple-rest")
        index += max(1, int(multirest.text)) if multirest is not None and (multirest.text or "").isdigit() else 1
    return numbers, len(numbers) == column_count


if __name__ == "__main__":
    sys.exit(main())
