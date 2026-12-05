"""Envoltorio del motor Clarity-OMR (https://github.com/clquwu/Clarity-OMR).

Clarity se ejecuta como subproceso (``omr.py`` del repo clonado en ``server/clarity``)
para no cargar PyTorch en el proceso del servidor web.
"""

import logging
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)

DEFAULT_REPO_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "clarity")


class OMRError(RuntimeError):
    """Fallo de Clarity-OMR con un mensaje apto para mostrar al usuario."""


def _env_bool(name, default):
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass
class OMRPipelineConfig:
    """Configuración de Clarity-OMR, leída de variables de entorno ``OMR_*``."""

    repo_path: str = field(default_factory=lambda: os.getenv("OMR_CLARITY_REPO_PATH", DEFAULT_REPO_PATH))
    python: str = field(default_factory=lambda: os.getenv("OMR_CLARITY_PYTHON", sys.executable))
    # "cpu", "cuda" o "auto" (cuda si torch detecta una GPU).
    device: str = field(default_factory=lambda: os.getenv("OMR_DEVICE", "auto"))
    # --fast usa beam 2 en lugar de 5: bastante más rápido en CPU con algo menos de precisión.
    fast: bool = field(default_factory=lambda: _env_bool("OMR_CLARITY_FAST", True))
    timeout_seconds: int = field(default_factory=lambda: int(os.getenv("OMR_TIMEOUT_SECONDS", "1200")))


class OMRPipeline:
    """Transcribe una imagen o PDF de partitura a MusicXML con Clarity-OMR.

    Clarity detecta cada pentagrama con YOLO (stage A), lo transcribe con un
    encoder DaViT + decoder (stage B) y ensambla el resultado en MusicXML.
    """

    # El modelo ocupa ~1 GB en memoria: se procesa una partitura cada vez.
    _semaphore = threading.Semaphore(1)

    def __init__(self, config=None):
        self.config = config or OMRPipelineConfig()
        self._resolved_device = None

    def transcribe(self, input_path):
        """Ejecuta Clarity sobre ``input_path`` y devuelve la ruta del MusicXML generado.

        El resultado se escribe junto a la entrada (``<nombre>.musicxml``); puede
        ser MusicXML plano o comprimido (.mxl). Lanza ``OMRError`` si algo falla.
        """
        if not os.path.exists(input_path):
            raise OMRError(f"No se encuentra el archivo de entrada: {input_path}")

        entrypoint = os.path.join(self.config.repo_path, "omr.py")
        if not os.path.isfile(entrypoint):
            raise OMRError(f"No se encuentra Clarity-OMR en {self.config.repo_path} (falta omr.py).")

        output_path = f"{os.path.splitext(input_path)[0]}.musicxml"
        device = self._device()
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
            with self._semaphore:
                logger.info("Ejecutando Clarity-OMR sobre %s", input_path)
                result = subprocess.run(
                    command,
                    cwd=self.config.repo_path,
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=self.config.timeout_seconds,
                )
        except subprocess.TimeoutExpired as error:
            raise OMRError(f"Clarity-OMR superó el tiempo máximo ({self.config.timeout_seconds}s).") from error
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)

        stderr_tail = (result.stderr or "")[-4000:]
        if result.returncode != 0:
            logger.warning("Clarity-OMR terminó con código %s:\n%s", result.returncode, stderr_tail)
            raise OMRError(_summarize_error(stderr_tail) or f"Clarity-OMR terminó con código {result.returncode}.")

        if not os.path.isfile(output_path):
            logger.warning("Clarity-OMR no generó salida:\n%s", stderr_tail)
            raise OMRError("Clarity-OMR no generó el archivo MusicXML.")

        return output_path

    def _device(self):
        """Resuelve el dispositivo una sola vez (``auto`` consulta a torch en un subproceso)."""
        if self._resolved_device:
            return self._resolved_device

        device = (self.config.device or "auto").strip().lower()
        if device == "auto":
            try:
                probe = subprocess.run(
                    [self.config.python, "-c", "import torch; print(torch.cuda.is_available())"],
                    capture_output=True,
                    text=True,
                    timeout=120,
                )
                device = "cuda" if probe.stdout.strip() == "True" else "cpu"
            except (OSError, subprocess.SubprocessError):
                device = "cpu"

        logger.info("Clarity-OMR usará el dispositivo: %s", device)
        self._resolved_device = device
        return device


def _summarize_error(stderr):
    """Extrae un mensaje legible de la salida de error de Clarity."""
    # La última línea no vacía del traceback suele ser el mensaje útil.
    lines = [line.strip() for line in stderr.splitlines() if line.strip()]
    if not lines:
        return ""
    last = lines[-1]
    if "No staff crops were detected" in last:
        return "No se detectaron pentagramas en la imagen. Prueba con una foto más nítida y recta."
    return last
