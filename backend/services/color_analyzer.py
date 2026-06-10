import io
from typing import Dict, Tuple, Optional, List
from PIL import Image
import numpy as np

# Импорт OpenCV с fallback
try:
    import cv2
    HAS_CV2 = True
except ImportError:
    cv2 = None
    HAS_CV2 = False


# Стандартные цвета для сопоставления (RGB)
STANDARD_COLORS = {
    "Белый": (255, 255, 255),
    "Чёрный": (0, 0, 0),
    "Серый": (128, 128, 128),
    "Красный": (220, 20, 60),
    "Синий": (30, 144, 255),
    "Зелёный": (34, 139, 34),
    "Жёлтый": (255, 215, 0),
    "Оранжевый": (255, 140, 0),
    "Коричневый": (139, 69, 19),
    "Бежевый": (245, 222, 179),
    "Розовый": (255, 105, 180),
    "Фиолетовый": (138, 43, 226),
    "Голубой": (0, 191, 255),
    "Бордовый": (128, 0, 32),
    "Хаки": (240, 230, 140),
    "Салатовый": (124, 252, 0),
    "Мятный": (60, 179, 113),
    "Персиковый": (255, 218, 185),
    "Лиловый": (200, 162, 200),
    "Терракотовый": (204, 78, 92),
}


def _match_color_name(rgb: List[int]) -> str:
    """Сопоставляет RGB со стандартным названием цвета."""
    r, g, b = int(rgb[0]), int(rgb[1]), int(rgb[2])

    # Проверяем близость к стандартным цветам по евклидову расстоянию
    min_distance = float("inf")
    best_match = "Другой"

    for name, standard_rgb in STANDARD_COLORS.items():
        distance = np.sqrt(
            (r - standard_rgb[0]) ** 2 +
            (g - standard_rgb[1]) ** 2 +
            (b - standard_rgb[2]) ** 2
        )
        if distance < min_distance:
            min_distance = distance
            best_match = name

    # Если расстояние слишком большое, возвращаем "Другой"
    if min_distance > 120:
        return "Другой"

    return best_match


def _prepare_pixels(image_bytes: bytes) -> Optional[np.ndarray]:
    """Подготавливает пиксели изображения для анализа."""
    try:
        img = Image.open(io.BytesIO(image_bytes))
        if img.mode != "RGB":
            img = img.convert("RGB")
        img.thumbnail((150, 150))
        data = np.array(img)
        pixels = data.reshape(-1, 3).astype(np.float32)

        # Фильтруем экстремальные тени/блики
        brightness = np.mean(pixels, axis=1)
        mask = (brightness > 40) & (brightness < 240)
        filtered = pixels[mask]

        if len(filtered) < 100:
            filtered = pixels

        return filtered
    except Exception:
        return None


def detect_dominant_color_cv(image_bytes: bytes) -> Optional[Dict]:
    """Определяет доминирующий цвет с помощью OpenCV k-means."""
    if not HAS_CV2 or cv2 is None:
        return None

    pixels = _prepare_pixels(image_bytes)
    if pixels is None or len(pixels) == 0:
        return None

    assert cv2 is not None
    criteria = (
        cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER,
        20,
        1.0,
    )
    _, labels, centers = cv2.kmeans(
        pixels,
        3,
        None,  # type: ignore[arg-type]
        criteria,
        10,
        cv2.KMEANS_RANDOM_CENTERS,
    )

    counts = np.bincount(labels.flatten())
    dominant_idx = int(np.argmax(counts))
    dominant_rgb = [int(c) for c in centers[dominant_idx]]
    confidence = float(counts[dominant_idx]) / float(len(labels))
    color_name = _match_color_name(dominant_rgb)

    return {
        "name": color_name,
        "rgb": dominant_rgb,
        "confidence": round(confidence, 3),
    }


def detect_dominant_color_simple(image_bytes: bytes) -> Optional[Dict]:
    """Упрощённая версия без OpenCV — использует PIL + numpy."""
    try:
        pixels = _prepare_pixels(image_bytes)
        if pixels is None or len(pixels) == 0:
            return None

        int_pixels = pixels.astype(np.uint8)
        # Квантизуем цвета до 32 уровней
        quantized = (int_pixels // 32) * 32 + 16
        unique, counts = np.unique(quantized, axis=0, return_counts=True)
        dominant_idx = int(np.argmax(counts))
        dominant = [int(c) for c in unique[dominant_idx]]
        confidence = float(np.max(counts)) / float(len(quantized))

        color_name = _match_color_name(dominant)

        return {
            "name": color_name,
            "rgb": dominant,
            "confidence": round(confidence, 3),
        }
    except Exception:
        return None


def detect_dominant_color(image_bytes: bytes) -> Optional[Dict]:
    """Автоматически выбирает лучший метод (OpenCV или fallback)."""
    if HAS_CV2:
        result = detect_dominant_color_cv(image_bytes)
        if result is not None:
            return result
    return detect_dominant_color_simple(image_bytes)


def find_best_color_match(detected_name: str, session_colors: list) -> Optional[str]:
    """
    Находит лучшее совпадение между определённым CV цветом и цветами сессии.
    Возвращает colorId или None.
    """
    if not detected_name or detected_name == "Другой":
        return None

    for color in session_colors:
        if color.name.lower() == detected_name.lower():
            return color.id

    # Нечёткое совпадение
    detected_lower = detected_name.lower()
    for color in session_colors:
        color_lower = color.name.lower()
        if detected_lower in color_lower or color_lower in detected_lower:
            return color.id

    return None
