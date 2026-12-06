"""Unión de las partituras de las páginas de un PDF en una sola.

Los motores OMR transcriben una página cada vez. Con un PDF de varias páginas se
transcribe cada una por separado (así se puede informar del progreso) y aquí se
juntan:

- las partes se emparejan por orden (la 1.ª parte de cada página con la 1.ª de
  la partitura, etc.). Si una página tiene menos partes, las que faltan se
  rellenan con compases de silencio; si tiene más, se añaden partes nuevas;
- los compases se renumeran seguidos;
- los cambios de clave, armadura y compás que el motor repite al principio de
  cada página se quitan si no cambian nada (si no, aparecerían como cambios).

También se une la confianza por compás de cada página (``confidence.json`` de
copisteria), con el número de compás ya renumerado y el índice de su página.
"""

import copy
from xml.etree import ElementTree

# Elementos de <attributes> que se comparan con el estado vigente de la parte.
_STATE_TAGS = ("divisions", "key", "time", "staves", "clef")


def merge_musicxml(texts):
    """Une los MusicXML (``score-partwise``) de varias páginas.

    Devuelve ``(texto, numeraciones)``: ``numeraciones[i]`` traduce el número de
    compás original de la página ``i`` al de la partitura unida.
    """
    roots = [ElementTree.fromstring(text.encode("utf-8")) for text in texts]
    for root in roots:
        if root.tag != "score-partwise":
            raise ValueError("Solo se pueden unir partituras score-partwise.")

    merged = roots[0]
    parts = merged.findall("part")
    numberings = []
    counter = _Counter()
    numberings.append(_renumber(parts, counter, 0))

    for root in roots[1:]:
        page_parts = root.findall("part")
        page_length = max((len(part.findall("measure")) for part in page_parts), default=0)
        merged_length = len(parts[0].findall("measure")) if parts else 0
        for index in range(len(parts), len(page_parts)):
            parts.append(_add_part(merged, root, page_parts[index], len(parts), parts, merged_length))

        reference = _measure_lengths(page_parts[0]) if page_parts else []
        for index, part in enumerate(parts):
            measures = page_parts[index].findall("measure") if index < len(page_parts) else []
            state = _part_state(part)
            for position in range(page_length):
                if position < len(measures):
                    measure = measures[position]
                    if position == 0:
                        _drop_repeated_attributes(measure, state)
                else:
                    measure = _rest_measure(*(reference[position] if position < len(reference) else (0, None)), state)
                part.append(measure)
        numberings.append(_renumber(parts, counter, merged_length))

    ElementTree.indent(merged)
    return ElementTree.tostring(merged, encoding="unicode", xml_declaration=True), numberings


def merge_confidence(confidences, numberings):
    """Une la confianza de cada página (``None`` si una no la tiene).

    Devuelve el formato de una página con ``pages`` (tamaño de cada una) en vez
    de ``page``, y cada compás con su ``page`` (índice). Las páginas cuya
    confianza no cuadra con su MusicXML (``aligned`` falso) no aportan compases:
    el editor simplemente no avisa de dudas en ellos.
    """
    if not confidences or any(confidence is None for confidence in confidences):
        return None
    measures = []
    for page, (confidence, numbering) in enumerate(zip(confidences, numberings, strict=True)):
        if not confidence.get("aligned"):
            continue
        for measure in confidence.get("measures", []):
            number = numbering.get(str(measure.get("number")))
            if number is not None:
                measures.append({**measure, "number": number, "page": page})
    first = confidences[0]
    return {
        "format": first.get("format"),
        "engine": first.get("engine"),
        "aligned": True,
        "pages": [confidence.get("page") for confidence in confidences],
        "measures": measures,
    }


class _Counter:
    """Último número de compás asignado (los compases se numeran seguidos)."""

    def __init__(self):
        self.last = 0


def _renumber(parts, counter, start):
    """Numera seguidos los compases desde la posición ``start`` y devuelve ``{viejo: nuevo}``.

    Se toma la numeración de la primera parte; un compás de anacrusa (número 0
    o ``implicit``) al principio de la partitura conserva el 0.
    """
    if not parts:
        return {}
    numbering = {}
    first_measures = parts[0].findall("measure")
    columns = [part.findall("measure") for part in parts]
    for position in range(start, len(first_measures)):
        old = first_measures[position].get("number") or ""
        pickup = position == 0 and (old == "0" or first_measures[0].get("implicit") == "yes")
        new = "0" if pickup else str(counter.last + 1)
        if not pickup:
            counter.last += 1
        numbering.setdefault(old, new)
        for measures in columns:
            if position < len(measures):
                measures[position].set("number", new)
    return numbering


def _part_state(part):
    """Divisiones, armadura, compás, pentagramas y claves vigentes al final de ``part``."""
    state = {"clef": {}}
    for attributes in part.iter("attributes"):
        for element in attributes:
            if element.tag == "clef":
                state["clef"][element.get("number", "1")] = _signature(element)
            elif element.tag in _STATE_TAGS:
                state[element.tag] = _signature(element)
    return state


def _signature(element):
    """Representación comparable de un elemento: etiqueta, atributos, texto e hijos (sin espacios de sangría)."""
    return (
        element.tag,
        tuple(sorted(element.attrib.items())),
        (element.text or "").strip(),
        tuple(_signature(child) for child in element),
    )


def _drop_repeated_attributes(measure, state):
    """Quita de los ``<attributes>`` del compás lo que no cambia el estado de la parte."""
    for attributes in measure.findall("attributes"):
        for element in list(attributes):
            if element.tag == "clef":
                same = state["clef"].get(element.get("number", "1")) == _signature(element)
            elif element.tag in _STATE_TAGS:
                same = state.get(element.tag) == _signature(element)
            else:
                continue
            if same:
                attributes.remove(element)
        if len(attributes) == 0:
            measure.remove(attributes)


def _measure_lengths(part):
    """``(duración, divisiones)`` de cada compás de ``part``; ``divisiones`` es el elemento vigente."""
    lengths = []
    divisions = None
    for measure in part.findall("measure"):
        found = measure.find("attributes/divisions")
        divisions = found if found is not None else divisions
        position = furthest = 0
        for element in measure:
            if element.tag == "note" and element.find("chord") is None or element.tag == "forward":
                position += int(element.findtext("duration") or 0)
            elif element.tag == "backup":
                position -= int(element.findtext("duration") or 0)
            furthest = max(furthest, position)
        lengths.append((furthest, divisions))
    return lengths


def _rest_measure(duration, divisions, state):
    """Compás de silencio de ``duration``, expresada en ``divisions`` (las vigentes en la parte de referencia)."""
    measure = ElementTree.Element("measure")
    if divisions is not None and state.get("divisions") != _signature(divisions):
        attributes = ElementTree.SubElement(measure, "attributes")
        attributes.append(copy.deepcopy(divisions))
        state["divisions"] = _signature(divisions)
    if duration > 0:
        note = ElementTree.SubElement(measure, "note")
        ElementTree.SubElement(note, "rest", measure="yes")
        ElementTree.SubElement(note, "duration").text = str(duration)
    return measure


def _add_part(merged, page_root, page_part, index, parts, merged_length):
    """Añade a la partitura unida una parte que aparece por primera vez en una página posterior."""
    part_id = f"P{index + 1}"
    existing_ids = {part.get("id") for part in parts}
    while part_id in existing_ids:
        part_id += "b"
    part_list = merged.find("part-list")
    source = next(
        (sp for sp in page_root.iter("score-part") if sp.get("id") == page_part.get("id")),
        None,
    )
    score_part = copy.deepcopy(source) if source is not None else ElementTree.Element("score-part")
    score_part.set("id", part_id)
    if score_part.find("part-name") is None:
        ElementTree.SubElement(score_part, "part-name").text = ""
    if part_list is not None:
        part_list.append(score_part)

    part = ElementTree.Element("part", id=part_id)
    state = {"clef": {}}
    measures = parts[0].findall("measure")[:merged_length]
    for measure, (duration, divisions) in zip(measures, _measure_lengths(parts[0]), strict=False):
        rest = _rest_measure(duration, divisions, state)
        rest.set("number", measure.get("number", ""))
        part.append(rest)
    merged.append(part)
    return part
