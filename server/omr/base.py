"""Interfaz común de los motores OMR (patrón Strategy).

Cada motor convierte una imagen (PNG) o un PDF de partitura en MusicXML. El resto
del servidor solo conoce esta interfaz, así que añadir o cambiar de motor no toca
la API ni los servicios.
"""

import logging
import os
import subprocess
import threading
from abc import ABC, abstractmethod
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)

# Los modelos ocupan bastante memoria: se procesa una partitura cada vez, sea cual sea el motor.
_semaphore = threading.Semaphore(1)


class OMRError(RuntimeError):
    """Fallo del motor OMR con un mensaje apto para mostrar al usuario."""


@dataclass
class OMRResult:
    """Resultado de una transcripción.

    ``extras`` son archivos opcionales que da el motor, por nombre lógico
    (p. ej. ``"reading"``: cajas y confianza por símbolo en copisteria).
    """

    musicxml_path: str
    extras: dict[str, str] = field(default_factory=dict)


class OMREngine(ABC):
    """Motor de reconocimiento óptico de partituras."""

    #: Identificador que se guarda en cada partitura (qué motor la generó).
    name = ""

    @abstractmethod
    def transcribe(self, input_path: str) -> OMRResult:
        """Transcribe ``input_path`` y devuelve las rutas generadas. Lanza ``OMRError`` si falla."""

    @staticmethod
    def run_exclusive(command, *, cwd=None, env=None, timeout, label):
        """Ejecuta el motor como subproceso, de uno en uno, traduciendo el tiempo agotado a ``OMRError``."""
        try:
            with _semaphore:
                logger.info("Ejecutando %s: %s", label, " ".join(map(str, command)))
                return subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
        except subprocess.TimeoutExpired as error:
            raise OMRError(f"{label} superó el tiempo máximo ({timeout}s).") from error


def env_bool(name, default):
    """Lee una variable de entorno booleana (1/true/yes/on)."""
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


_resolved_devices = {}


def resolve_device(python, requested):
    """Devuelve ``cpu`` o ``cuda``. Con ``auto`` pregunta a torch (en un subproceso) una sola vez."""
    device = (requested or "auto").strip().lower()
    if device != "auto":
        return device
    if python not in _resolved_devices:
        try:
            probe = subprocess.run(
                [python, "-c", "import torch; print(torch.cuda.is_available())"],
                capture_output=True,
                text=True,
                timeout=120,
            )
            _resolved_devices[python] = "cuda" if probe.stdout.strip() == "True" else "cpu"
        except (OSError, subprocess.SubprocessError):
            _resolved_devices[python] = "cpu"
        logger.info("Los motores OMR usarán el dispositivo: %s", _resolved_devices[python])
    return _resolved_devices[python]


def last_error_line(stderr):
    """Última línea no vacía de un traceback: suele ser el mensaje útil."""
    lines = [line.strip() for line in (stderr or "").splitlines() if line.strip()]
    return lines[-1] if lines else ""
