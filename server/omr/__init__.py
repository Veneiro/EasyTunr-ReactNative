"""Reconocimiento óptico de partituras (OMR) con motores intercambiables.

``create_engine`` elige el motor con la variable de entorno ``OMR_ENGINE``
(``copisteria`` por defecto, o ``clarity``).
"""

import os

from .base import OMREngine, OMRError, OMRResult
from .clarity import ClarityConfig, ClarityEngine
from .copisteria import CopisteriaConfig, CopisteriaEngine

ENGINES = {
    "copisteria": CopisteriaEngine,
    "clarity": ClarityEngine,
}

DEFAULT_ENGINE = "copisteria"


def create_engine(name=None):
    """Crea el motor ``name`` (o el de ``OMR_ENGINE``)."""
    key = (name or os.getenv("OMR_ENGINE", DEFAULT_ENGINE)).strip().lower()
    if key not in ENGINES:
        raise ValueError(f"OMR_ENGINE desconocido: {key!r} (opciones: {', '.join(ENGINES)})")
    return ENGINES[key]()


__all__ = [
    "ENGINES",
    "ClarityConfig",
    "ClarityEngine",
    "CopisteriaConfig",
    "CopisteriaEngine",
    "OMREngine",
    "OMRError",
    "OMRResult",
    "create_engine",
]
