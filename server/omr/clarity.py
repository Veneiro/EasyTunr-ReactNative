"""Motor Clarity-OMR (https://github.com/clquwu/Clarity-OMR).

Clarity se ejecuta como subproceso (``omr.py`` del repo clonado en ``server/clarity``)
para no cargar PyTorch en el proceso del servidor web.
"""

import logging
import os
import shutil
import sys
import tempfile
from dataclasses import dataclass, field

from .base import OMREngine, OMRError, OMRResult, env_bool, last_error_line, resolve_device

logger = logging.getLogger(__name__)

DEFAULT_REPO_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "clarity")


@dataclass
class ClarityConfig:
    """Configuración de Clarity-OMR, leída de variables de entorno ``OMR_*``."""

    repo_path: str = field(default_factory=lambda: os.getenv("OMR_CLARITY_REPO_PATH", DEFAULT_REPO_PATH))
    python: str = field(default_factory=lambda: os.getenv("OMR_CLARITY_PYTHON", sys.executable))
    # "cpu", "cuda" o "auto" (cuda si torch detecta una GPU).
    device: str = field(default_factory=lambda: os.getenv("OMR_DEVICE", "auto"))
    # --fast usa beam 2 en lugar de 5: bastante más rápido en CPU con algo menos de precisión.
    fast: bool = field(default_factory=lambda: env_bool("OMR_CLARITY_FAST", True))
    timeout_seconds: int = field(default_factory=lambda: int(os.getenv("OMR_TIMEOUT_SECONDS", "1200")))


class ClarityEngine(OMREngine):
    """Transcribe con Clarity-OMR: detecta cada pentagrama con YOLO (stage A), lo
    transcribe con un encoder DaViT + decoder (stage B) y ensambla el MusicXML.

    Admite PDF de varias páginas. No da posiciones ni confianza por nota.
    """

    name = "clarity-omr"

    def __init__(self, config=None):
        self.config = config or ClarityConfig()

    def transcribe(self, input_path):
        """El MusicXML se escribe junto a la entrada (``<nombre>.musicxml``); puede ser plano o comprimido (.mxl)."""
        if not os.path.exists(input_path):
            raise OMRError(f"No se encuentra el archivo de entrada: {input_path}")

        entrypoint = os.path.join(self.config.repo_path, "omr.py")
        if not os.path.isfile(entrypoint):
            raise OMRError(f"No se encuentra Clarity-OMR en {self.config.repo_path} (falta omr.py).")

        output_path = f"{os.path.splitext(input_path)[0]}.musicxml"
        device = resolve_device(self.config.python, self.config.device)
        command = [self.config.python, entrypoint, input_path, "-o", output_path, "--device", device]
        # Clarity solo admite --fast en CPU.
        if self.config.fast and device == "cpu":
            command.append("--fast")

        env = os.environ.copy()
        # El checkpoint ya incluye el backbone completo: no descargar pesos de ImageNet.
        env.setdefault("OMR_DISABLE_BACKBONE_PRETRAINED", "1")

        work_dir = tempfile.mkdtemp(prefix="clarity-")
        command += ["--work-dir", work_dir]
        try:
            result = self.run_exclusive(
                command,
                cwd=self.config.repo_path,
                env=env,
                timeout=self.config.timeout_seconds,
                label="Clarity-OMR",
            )
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)

        stderr_tail = (result.stderr or "")[-4000:]
        if result.returncode != 0:
            logger.warning("Clarity-OMR terminó con código %s:\n%s", result.returncode, stderr_tail)
            raise OMRError(_summarize_error(stderr_tail) or f"Clarity-OMR terminó con código {result.returncode}.")

        if not os.path.isfile(output_path):
            logger.warning("Clarity-OMR no generó salida:\n%s", stderr_tail)
            raise OMRError("Clarity-OMR no generó el archivo MusicXML.")

        return OMRResult(musicxml_path=output_path)


def _summarize_error(stderr):
    """Extrae un mensaje legible de la salida de error de Clarity."""
    last = last_error_line(stderr)
    if "No staff crops were detected" in last:
        return "No se detectaron pentagramas en la imagen. Prueba con una foto más nítida y recta."
    return last
