"""Preprocesado de fotos de partituras antes del OMR (OpenCV).

Pensado para las fotos que no pasan por el escáner de documentos del móvil
(galería, web). Son tres pasos independientes, y cada uno solo actúa si detecta
que hace falta, para no estropear una imagen que ya está bien:

1. ``perspective``: busca el borde de la hoja, la recorta y la pone de frente.
2. ``deskew``: endereza la imagen según la inclinación de los pentagramas.
3. ``lighting``: quita sombras y luz desigual dividiendo por el fondo del papel.

No corrige hojas curvadas ni giros de 90°.
"""

import logging
import math

import cv2
import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

# El análisis se hace sobre una copia reducida a este lado mayor (rápido y con menos ruido).
ANALYSIS_SIDE = 1200

# Hoja: fracción de la foto que ocupa. Si la llena casi entera, ya está recortada.
MIN_PAGE_AREA = 0.25
MAX_PAGE_AREA = 0.95
# Cuánto se parece el contorno al cuadrilátero (una hoja curvada o tapada no se corrige).
MIN_QUAD_FIT = 0.95
# Si una esquina está pegada al borde de la foto, la hoja está cortada y no se conoce su forma.
BORDER_MARGIN = 0.005
# Umbrales de brillo que se prueban, como fracción del de Otsu (los bajos son para hojas con sombra).
THRESHOLD_FACTORS = (1.0, 0.9, 0.8, 0.7, 0.6, 0.5)
# Un lado es un borde de verdad si fuera hay como mucho este brillo respecto al papel…
MAX_OUTSIDE_LEVEL = 0.88
# …en al menos esta parte de su longitud.
MIN_EDGE_COVERAGE = 0.8

# Inclinación (grados): por debajo no se nota y por encima no es fiable.
MIN_SKEW = 0.3
MAX_SKEW = 20.0
# Un pentagrama son cinco líneas: con menos segmentos no se puede medir la inclinación.
MIN_STAFF_SEGMENTS = 5

# Se corrige la luz si el papel más oscuro no llega a esta fracción del más claro…
MIN_EVENNESS = 0.85
# …o si el papel más claro es más oscuro que esto (0–255).
MIN_PAPER_LEVEL = 190


def preprocess_photo(image):
    """Corrige la foto ``image`` (PIL, RGB) y devuelve ``(imagen, pasos aplicados)``.

    Es una mejora opcional: si un paso falla, se sigue con la imagen que hubiera.
    """
    pixels = cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2BGR)
    applied = []
    for name, step in (("perspective", crop_page), ("deskew", deskew), ("lighting", even_lighting)):
        try:
            result = step(pixels)
        except cv2.error:
            logger.exception("Falló el paso de preprocesado %s; se omite", name)
            continue
        if result is not None:
            pixels = result
            applied.append(name)
    if not applied:
        return image, applied
    return Image.fromarray(cv2.cvtColor(pixels, cv2.COLOR_BGR2RGB)), applied


# ---------------------------------------------------------------- hoja y perspectiva


def crop_page(pixels):
    """Recorta la hoja y la pone de frente. ``None`` si no se ve entera o ya está recortada."""
    corners = find_page(pixels)
    if corners is None:
        return None
    top_left, top_right, bottom_right, bottom_left = corners
    width = round(max(math.dist(top_left, top_right), math.dist(bottom_left, bottom_right)))
    height = round(max(math.dist(top_left, bottom_left), math.dist(top_right, bottom_right)))
    target = np.array([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]], dtype=np.float32)
    matrix = cv2.getPerspectiveTransform(corners, target)
    return cv2.warpPerspective(pixels, matrix, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def find_page(pixels):
    """Esquinas de la hoja (arriba-izquierda y en sentido horario) o ``None`` si no está clara.

    Con sombra, un solo umbral puede confundir el borde de la sombra con el de la
    hoja y cortar música. Por eso se prueban varios y solo vale un cuadrilátero
    con un salto de brillo en sus cuatro lados; si hay más de uno, el mayor.
    """
    small, scale = _shrink(pixels)
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    otsu, _ = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    candidates = [_bright_quad(gray, otsu * factor) for factor in THRESHOLD_FACTORS]
    valid = [quad for quad in candidates if quad is not None and _has_real_edges(gray, quad)]
    return max(valid, key=cv2.contourArea) / scale if valid else None


def _bright_quad(gray, threshold):
    """Cuadrilátero de la mayor mancha más clara que ``threshold``, o ``None`` si no parece una hoja."""
    height, width = gray.shape
    bright = np.where(gray > threshold, 255, 0).astype(np.uint8)
    # Tapa los pentagramas y las notas, para que la hoja sea una sola mancha clara.
    bright = cv2.morphologyEx(bright, cv2.MORPH_CLOSE, _kernel(max(height, width) // 40))
    # Separa la hoja de otros objetos claros que la toquen por poco.
    bright = cv2.morphologyEx(bright, cv2.MORPH_OPEN, _kernel(max(height, width) // 80))

    contours, _ = cv2.findContours(bright, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    contour = max(contours, key=cv2.contourArea)
    if not MIN_PAGE_AREA <= cv2.contourArea(contour) / (height * width) <= MAX_PAGE_AREA:
        return None
    hull = cv2.convexHull(contour)
    quad = cv2.approxPolyDP(hull, 0.02 * cv2.arcLength(hull, True), True)
    if len(quad) != 4 or not cv2.isContourConvex(quad):
        return None
    if cv2.contourArea(contour) / cv2.contourArea(quad) < MIN_QUAD_FIT:
        return None

    corners = _sort_corners(quad.reshape(4, 2).astype(np.float32))
    margin = np.array([width, height]) * BORDER_MARGIN
    inside = (corners > margin) & (corners < np.array([width, height]) - 1 - margin)
    return corners if inside.all() else None


def _has_real_edges(gray, corners):
    """Si en los cuatro lados el papel es claramente más claro que lo que hay justo fuera."""
    height, width = gray.shape
    center = corners.mean(axis=0)
    offset = max(height, width) / 100
    for start, end in zip(corners, np.roll(corners, -1, axis=0), strict=True):
        along = end - start
        normal = np.array([-along[1], along[0]]) / np.linalg.norm(along)
        if np.dot(center - start, normal) < 0:
            normal = -normal
        points = start + np.linspace(0.05, 0.95, 60)[:, None] * along
        levels = []
        for side in (points + normal * offset, points - normal * offset):
            x, y = np.clip(side.round().astype(int), 0, [width - 1, height - 1]).T
            levels.append(gray[y, x].astype(float))
        paper, outside = levels
        if np.mean(outside < paper * MAX_OUTSIDE_LEVEL) < MIN_EDGE_COVERAGE:
            return False
    return True


def _sort_corners(points):
    """Ordena cuatro puntos: arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda."""
    center = points.mean(axis=0)
    angles = np.arctan2(points[:, 1] - center[1], points[:, 0] - center[0])
    clockwise = points[np.argsort(angles)]
    first = int(np.argmin(clockwise.sum(axis=1)))
    return np.roll(clockwise, -first, axis=0)


# ---------------------------------------------------------------- inclinación


def deskew(pixels):
    """Gira la imagen para poner horizontales los pentagramas. ``None`` si no hace falta."""
    angle = staff_angle(pixels)
    if angle is None or not MIN_SKEW <= abs(angle) <= MAX_SKEW:
        return None
    height, width = pixels.shape[:2]
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
    # El lienzo crece para no cortar las esquinas.
    cos, sin = abs(matrix[0, 0]), abs(matrix[0, 1])
    new_width, new_height = round(width * cos + height * sin), round(width * sin + height * cos)
    matrix[0, 2] += (new_width - width) / 2
    matrix[1, 2] += (new_height - height) / 2
    # Las esquinas nuevas se rellenan con el color del papel (el más habitual).
    paper = tuple(float(value) for value in np.median(pixels.reshape(-1, 3), axis=0))
    return cv2.warpAffine(pixels, matrix, (new_width, new_height), flags=cv2.INTER_CUBIC, borderValue=paper)


def staff_angle(pixels):
    """Inclinación de los pentagramas en grados (positiva si bajan hacia la derecha) o ``None``."""
    small, _ = _shrink(pixels)
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    ink = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 25, 10)
    width = small.shape[1]
    segments = cv2.HoughLinesP(
        ink, 1, np.pi / 1800, threshold=width // 6, minLineLength=width // 4, maxLineGap=width // 60
    )
    if segments is None:
        return None
    x1, y1, x2, y2 = segments.reshape(-1, 4).astype(float).T
    angles = np.degrees(np.arctan2(y2 - y1, x2 - x1))
    lengths = np.hypot(x2 - x1, y2 - y1)
    flat = np.abs(angles) <= MAX_SKEW
    if flat.sum() < MIN_STAFF_SEGMENTS:
        return None
    return _weighted_median(angles[flat], lengths[flat])


def _weighted_median(values, weights):
    order = np.argsort(values)
    cumulative = np.cumsum(weights[order])
    return float(values[order][np.searchsorted(cumulative, cumulative[-1] / 2)])


# ---------------------------------------------------------------- luz


def even_lighting(pixels):
    """Deja el papel blanco y uniforme, en escala de grises. ``None`` si la luz ya es buena."""
    gray = cv2.cvtColor(pixels, cv2.COLOR_BGR2GRAY)
    background = paper_background(gray)
    dark, light = np.percentile(background, (5, 95))
    if light >= MIN_PAPER_LEVEL and dark / max(light, 1) >= MIN_EVENNESS:
        return None
    flat = cv2.divide(gray, np.maximum(background, 1), scale=255)
    # La tinta de una foto oscura queda gris: se estira para que vuelva a ser negra.
    ink = float(np.percentile(flat, 1))
    if ink < 200:
        flat = np.clip((flat.astype(np.float32) - ink) * (255 / (255 - ink)), 0, 255).astype(np.uint8)
    return cv2.cvtColor(flat, cv2.COLOR_GRAY2BGR)


def paper_background(gray):
    """Brillo del papel en cada punto, sin la tinta (dilatar borra lo oscuro y pequeño)."""
    small, _ = _shrink(gray)
    background = cv2.dilate(small, _kernel(max(small.shape) // 50))
    background = cv2.medianBlur(background, max(small.shape) // 30 | 1)
    return cv2.resize(background, (gray.shape[1], gray.shape[0]), interpolation=cv2.INTER_LINEAR)


# ---------------------------------------------------------------- utilidades


def _shrink(pixels):
    """Copia reducida a ``ANALYSIS_SIDE`` y la escala usada (1 si ya era pequeña)."""
    scale = min(1.0, ANALYSIS_SIDE / max(pixels.shape[:2]))
    if scale == 1.0:
        return pixels, scale
    return cv2.resize(pixels, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA), scale


def _kernel(size):
    size = max(3, size | 1)
    return cv2.getStructuringElement(cv2.MORPH_RECT, (size, size))
