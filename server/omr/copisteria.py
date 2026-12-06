"""Motor copisteria (https://github.com/kobimusic/copisteria, Apache-2.0).

Es el lector que hay detrás del escáner de la app Aria (ScoreScanner). Detecta los
símbolos con un YOLO pequeño y los ordena con un modelo de evidencias. Es mucho más
rápido que Clarity en CPU y da caja y confianza por símbolo (``reading.json``).

Se instala en la imagen Docker en ``/opt/copisteria`` (con la estructura del repo,
porque lee archivos de su carpeta ``models/``) y se ejecuta como subproceso a
través de ``copisteria_runner.py``, que además exporta la confianza por compás.
"""

import logging
import os
import shutil
import sys
import tempfile
from dataclasses import dataclass, field

from .base import OMREngine, OMRError, OMRResult, last_error_line, resolve_device

logger = logging.getLogger(__name__)

RUNNER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "copisteria_runner.py")

# Archivos que deja el runner además del MusicXML, por nombre lógico (ver OMRResult.extras).
# Las cajas de confidence.json están en píxeles de la página que lee copisteria: la
# imagen normalizada que se guarda o, con un PDF, la página renderizada (extra "page").
EXTRA_OUTPUTS = {"reading": "page.reading.json", "confidence": "page.confidence.json"}

# Pesos del detector de símbolos según el tamaño (ver models/README.md de copisteria).
DETECTOR_WEIGHTS = {
    "2m": os.path.join("small", "v7_obj-recall_best.pt"),  # copista-2m: 1,94 M parámetros
    "28m": os.path.join("small", "v7_obj-recall-30m_best.pt"),  # copista-28m: 28,7 M parámetros
}


@dataclass
class CopisteriaConfig:
    """Configuración de copisteria, leída de variables de entorno ``OMR_COPISTERIA_*``."""

    repo_path: str = field(default_factory=lambda: os.getenv("OMR_COPISTERIA_REPO_PATH", "/opt/copisteria"))
    python: str = field(default_factory=lambda: os.getenv("OMR_COPISTERIA_PYTHON", sys.executable))
    # 2m: el más rápido y el que mejor salió en la prueba E1 (docs/memoria/experimentos.md).
    detector: str = field(default_factory=lambda: os.getenv("OMR_COPISTERIA_DETECTOR", "2m"))
    device: str = field(default_factory=lambda: os.getenv("OMR_DEVICE", "auto"))
    timeout_seconds: int = field(default_factory=lambda: int(os.getenv("OMR_TIMEOUT_SECONDS", "1200")))


class CopisteriaEngine(OMREngine):
    """Transcribe una página con copisteria.

    copisteria lee una página cada vez. La app le pasa siempre imágenes: los PDF y
    los escaneos de varias páginas se separan y se unen en ``services/image_conversion``.
    Si se le pasa un PDF directamente, transcribe solo la primera página.
    """

    name = "copisteria"

    def __init__(self, config=None):
        self.config = config or CopisteriaConfig()

    def transcribe(self, input_path):
        """Escribe ``<nombre>.musicxml`` junto a la entrada, y ``.reading.json`` y ``.confidence.json`` como extras."""
        if not os.path.exists(input_path):
            raise OMRError(f"No se encuentra el archivo de entrada: {input_path}")
        models = os.path.join(self.config.repo_path, "models")
        detector = DETECTOR_WEIGHTS.get(self.config.detector)
        if detector is None:
            raise OMRError(f"Detector de copisteria desconocido: {self.config.detector} (usa 2m o 28m).")
        for weights in ("evidence-2m.pt", detector):
            if not os.path.isfile(os.path.join(models, weights)):
                raise OMRError(f"Faltan los pesos de copisteria: {os.path.join(models, weights)}")

        base = os.path.splitext(input_path)[0]
        work_dir = tempfile.mkdtemp(prefix="copisteria-")
        try:
            # copisteria nombra la salida como la página: se trabaja con una copia de nombre fijo.
            page = os.path.join(work_dir, "page.png")
            is_pdf = input_path.lower().endswith(".pdf")
            if is_pdf:
                _render_first_pdf_page(input_path, page)
            else:
                shutil.copyfile(input_path, page)

            out_dir = os.path.join(work_dir, "out")
            command = [
                self.config.python,
                RUNNER,
                page,
                "--out",
                out_dir,
                "--detector",
                self.config.detector,
                "--device",
                resolve_device(self.config.python, self.config.device),
            ]
            result = self.run_exclusive(
                command,
                cwd=self.config.repo_path,
                env=os.environ.copy(),
                timeout=self.config.timeout_seconds,
                label="copisteria",
            )
            stderr_tail = (result.stderr or "")[-4000:]
            if result.returncode != 0:
                logger.warning("copisteria terminó con código %s:\n%s", result.returncode, stderr_tail)
                raise OMRError(last_error_line(stderr_tail) or f"copisteria terminó con código {result.returncode}.")

            musicxml = os.path.join(out_dir, "page.musicxml")
            if not os.path.isfile(musicxml):
                logger.warning("copisteria no generó salida:\n%s", stderr_tail)
                raise OMRError("copisteria no generó el archivo MusicXML.")

            output = OMRResult(musicxml_path=f"{base}.musicxml")
            shutil.move(musicxml, output.musicxml_path)
            if is_pdf:  # para poder mostrar la página junto al editor
                output.extras["page"] = f"{base}.page.png"
                shutil.copyfile(page, output.extras["page"])
            for key, name in EXTRA_OUTPUTS.items():
                path = os.path.join(out_dir, name)
                if os.path.isfile(path):
                    output.extras[key] = f"{base}.{key}.json"
                    shutil.move(path, output.extras[key])
            return output
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)


def _render_first_pdf_page(pdf_path, png_path, dpi=300):
    """Renderiza la primera página del PDF a PNG (300 ppp, como un escaneo)."""
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(pdf_path)
    try:
        if len(pdf) > 1:
            logger.info("PDF de %s páginas: copisteria solo transcribe la primera de momento.", len(pdf))
        pdf[0].render(scale=dpi / 72).to_pil().save(png_path)
    finally:
        pdf.close()
