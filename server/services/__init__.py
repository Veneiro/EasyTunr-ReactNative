"""Lógica de negocio del backend, independiente de las rutas HTTP."""


class ConversionError(Exception):
    """Error de conversión cuyo mensaje se puede mostrar tal cual al usuario."""
