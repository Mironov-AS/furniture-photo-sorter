"""
Анализ фотографий мягкой мебели для определения ракурса съёмки.
Комбинирует OpenCV анализ + YandexGPT для интеллектуальной классификации.
"""
import cv2
import numpy as np
import httpx
import json
import asyncio
from typing import Optional, Dict, Any, List, Tuple
from dataclasses import dataclass
from config import get_settings


@dataclass
class ImageFeatures:
    """Характеристики изображения"""
    aspect_ratio: float
    object_width_ratio: float
    object_height_ratio: float
    object_center_x: float  # 0-1, где 0.5 = центр
    object_center_y: float
    symmetry_score: float  # 0-1
    edge_direction: str    # 'vertical', 'horizontal', 'mixed'
    brightness_distribution: str  # 'uniform', 'darker_bottom', 'darker_top'
    dominant_colors: List[tuple]  # список (count, (r,g,b))


class FurnitureViewClassifier:
    """
    Классификатор ракурсов мягкой мебели.
    Использует OpenCV для извлечения признаков и YandexGPT для классификации.
    """
    
    def __init__(self):
        self.settings = get_settings()
        self.api_key = self.settings.yandex_art_api_key
        self.analysis_size = (640, 480)
        
    def analyze(self, image_path: str, view_types: List[str]) -> Dict[str, Any]:
        """Анализирует изображение и определяет тип ракурса."""
        try:
            # 1. OpenCV анализ - извлекаем признаки
            img = cv2.imread(image_path)
            if img is None:
                return self._fallback(view_types, "Не удалось прочитать изображение")
            
            features = self._extract_features(img)
            
            # 2. Генерируем текстовое описание
            description = self._generate_description(features)
            
            # 3. Отправляем в YandexGPT для классификации
            view_type, confidence = self._classify_with_gpt(description, view_types)
            
            print(f"[CV+GPT] features: ratio={features.aspect_ratio:.2f}, "
                  f"symmetry={features.symmetry_score:.2f}, "
                  f"position=({features.object_center_x:.1f}, {features.object_center_y:.1f})")
            print(f"[CV+GPT] description: {description}")
            print(f"[CV+GPT] result: {view_type} ({confidence}%)")
            
            return {
                "viewType": view_type,
                "confidence": confidence,
                "reasoning": f"Анализ: {description}",
                "_features": {
                    "aspect_ratio": round(features.aspect_ratio, 2),
                    "symmetry": round(features.symmetry_score, 2),
                    "position": f"({round(features.object_center_x, 1)}, {round(features.object_center_y, 1)})",
                    "edge_direction": features.edge_direction
                }
            }
            
        except Exception as e:
            print(f"[CV+GPT] Error: {e}")
            return self._fallback(view_types, str(e))
    
    def classify_furniture_view(self, image_path: str, view_types: List[str]) -> Dict[str, Any]:
        """Алиас для analyze() для обратной совместимости с classifier.py"""
        return self.analyze(image_path, view_types)
    
    def _extract_features(self, img: np.ndarray) -> ImageFeatures:
        """Извлекает признаки изображения через OpenCV"""
        
        height, width = img.shape[:2]
        aspect_ratio = width / height
        
        # Grayscale для анализа
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        
        # 1. Находим объект (мебель) через пороговое разделение
        blurred = cv2.GaussianBlur(gray, (21, 21), 0)
        _, thresh = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        if contours:
            largest = max(contours, key=cv2.contourArea)
            x, y, w, h = cv2.boundingRect(largest)
        else:
            x, y, w, h = 0, 0, width, height
        
        obj_width_ratio = w / width
        obj_height_ratio = h / height
        obj_center_x = (x + w // 2) / width
        obj_center_y = (y + h // 2) / height
        
        # 2. Анализ симметрии
        symmetry_score = self._analyze_symmetry(gray, width, height)
        
        # 3. Анализ направления линий
        edge_direction = self._analyze_edges(img)
        
        # 4. Анализ распределения яркости
        brightness = self._analyze_brightness(gray, height)
        
        # 5. Доминирующие цвета
        colors = self._get_dominant_colors(img)
        
        return ImageFeatures(
            aspect_ratio=aspect_ratio,
            object_width_ratio=obj_width_ratio,
            object_height_ratio=obj_height_ratio,
            object_center_x=obj_center_x,
            object_center_y=obj_center_y,
            symmetry_score=symmetry_score,
            edge_direction=edge_direction,
            brightness_distribution=brightness,
            dominant_colors=colors
        )
    
    def _analyze_symmetry(self, gray: np.ndarray, width: int, height: int) -> float:
        """Анализирует горизонтальную симметрию"""
        mid = width // 2
        left = gray[:, :mid]
        right = cv2.flip(gray[:, mid:], 1)
        left_resized = cv2.resize(left, (100, 100))
        right_resized = cv2.resize(right, (100, 100))
        diff = np.mean(np.abs(left_resized.astype(float) - right_resized.astype(float)))
        return max(0, min(1, 1 - diff / 128.0))
    
    def _analyze_edges(self, img: np.ndarray) -> str:
        """Определяет направление доминирующих линий"""
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        edges = cv2.Canny(gray, 50, 150)
        lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=50, minLineLength=30, maxLineGap=10)
        
        if lines is None or len(lines) < 5:
            sobelx = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=5)
            sobely = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=5)
            var_x, var_y = np.var(sobelx), np.var(sobely)
            if var_x > var_y * 1.5:
                return 'horizontal'
            elif var_y > var_x * 1.5:
                return 'vertical'
            return 'mixed'
        
        angles = []
        for line in lines[:100]:
            x1, y1, x2, y2 = line[0]
            angle = np.abs(np.arctan2(y2 - y1, x2 - x1) * 180 / np.pi)
            angles.append(angle)
        
        vertical = sum(1 for a in angles if (a > 80 or a < 10))
        horizontal = sum(1 for a in angles if (40 < a < 50 or 130 < a < 140))
        
        if vertical > horizontal * 1.5:
            return 'vertical'
        elif horizontal > vertical * 1.5:
            return 'horizontal'
        return 'mixed'
    
    def _analyze_brightness(self, gray: np.ndarray, height: int) -> str:
        """Анализирует распределение яркости по вертикали"""
        top_half = gray[:height//2]
        bottom_half = gray[height//2:]
        avg_top = np.mean(top_half)
        avg_bottom = np.mean(bottom_half)
        
        if abs(avg_top - avg_bottom) < 10:
            return 'uniform'
        elif avg_bottom > avg_top:
            return 'darker_top'
        return 'darker_bottom'
    
    def _get_dominant_colors(self, img: np.ndarray) -> List[tuple]:
        """Получает доминирующие цвета"""
        resized = cv2.resize(img, (50, 50))
        pixels = resized.reshape(-1, 3)
        pixels = pixels.astype(np.float32)
        
        criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 10, 1.0)
        _, labels, centers = cv2.kmeans(pixels, 5, None, criteria, 10, cv2.KMEANS_RANDOM_CENTERS)
        
        counts = np.bincount(labels.flatten())
        colors = [(int(counts[i]), tuple(map(int, centers[i]))) for i in range(len(counts))]
        colors.sort(reverse=True)
        return colors[:3]
    
    def _generate_description(self, features: ImageFeatures) -> str:
        """Генерирует текстовое описание для GPT"""
        
        # Формируем описание
        parts = []
        
        # Соотношение сторон
        if features.aspect_ratio > 1.5:
            parts.append("горизонтальное широкоформатное изображение")
        elif features.aspect_ratio < 0.7:
            parts.append("вертикальное изображение")
        else:
            parts.append("квадратное/стандартное изображение")
        
        # Симметрия
        if features.symmetry_score > 0.6:
            parts.append("симметричная композиция")
        elif features.symmetry_score < 0.3:
            parts.append("асимметричная композиция")
        
        # Позиция объекта
        if abs(features.object_center_x - 0.5) < 0.15:
            parts.append("объект в центре")
        elif features.object_center_x < 0.4:
            parts.append("объект смещён влево")
        elif features.object_center_x > 0.6:
            parts.append("объект смещён вправо")
        
        # Размер объекта
        if features.object_width_ratio > 0.7:
            parts.append("объект занимает большую часть кадра")
        elif features.object_width_ratio < 0.4:
            parts.append("объект занимает малую часть кадра")
        
        # Направление линий
        if features.edge_direction == 'vertical':
            parts.append("преобладают вертикальные линии")
        elif features.edge_direction == 'horizontal':
            parts.append("преобладают горизонтальные линии")
        
        return "; ".join(parts)
    
    def _classify_with_gpt(self, description: str, view_types: List[str]) -> Tuple[str, float]:
        """Классифицирует ракурс с помощью YandexGPT"""
        
        view_types_str = ", ".join(view_types)
        
        prompt = f"""Проанализируй описание фотографии мягкой мебели (дивана/кресла) и определи ракурс съёмки.

Доступные типы: {view_types_str}

Описание изображения: {description}

Правила определения:
- Прямой вид: симметричная композиция, объект в центре, горизонтальные линии
- Угловой вид: асимметричная композиция, объект смещён, угловая перспектива
- Вид сверху: объект сверху, вид на поверхность
- Вид сбоку (слева): объект смещён вправо, видна левая боковая сторона
- Вид сбоку (справа): объект смещён влево, видна правая боковая сторона
- Вид сзади: объект в центре, вертикальные линии спинки

Ответь ТОЛЬКО в формате JSON:
{{"viewType": "Название типа", "confidence": 0-100}}
"""
        
        try:
            # Синхронный вызов GPT
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            result = loop.run_until_complete(self._call_gpt(prompt))
            loop.close()
            
            if result:
                return result['viewType'], result['confidence']
            
        except Exception as e:
            print(f"[GPT] Error: {e}")
        
        # Fallback на правила OpenCV
        return self._opencl_fallback(description, view_types)
    
    async def _call_gpt(self, prompt: str) -> Optional[Dict]:
        """Вызывает YandexGPT API"""
        headers = {
            "Authorization": f"Api-Key {self.api_key}",
            "Content-Type": "application/json"
        }
        
        payload = {
            "modelUri": "gpt://b1g0i9ec4ojktqk4t58k/yandexgpt/latest",
            "completionOptions": {
                "stream": False,
                "temperature": 0.3,
                "maxTokens": 50
            },
            "messages": [
                {"role": "system", "text": "Ты классификатор фото мебели. Отвечай ТОЛЬКО валидным JSON."},
                {"role": "user", "text": prompt}
            ]
        }
        
        async with httpx.AsyncClient(timeout=60.0) as client:
            # Запускаем операцию
            resp = await client.post(
                "https://llm.api.cloud.yandex.net/foundationModels/v1/completionAsync",
                headers=headers,
                json=payload
            )
            
            if resp.status_code != 200:
                return None
            
            result = resp.json()
            op_id = result.get("id")
            
            if not op_id:
                return None
            
            # Ждём результат (до 30 секунд)
            for _ in range(10):
                await asyncio.sleep(3)
                status = await client.get(
                    f"https://operation.api.cloud.yandex.net/operations/{op_id}",
                    headers=headers
                )
                status_data = status.json()
                
                if status_data.get("done", False):
                    response = status_data.get("response", {})
                    alternatives = response.get("alternatives", [])
                    
                    if alternatives:
                        text = alternatives[0].get("message", {}).get("text", "")
                        return self._parse_gpt_response(text)
                    
                    break
        
        return None
    
    def _parse_gpt_response(self, text: str) -> Optional[Dict]:
        """Парсит ответ GPT в JSON"""
        try:
            import re
            # Ищем JSON в тексте
            match = re.search(r'\{[^{}]*\}', text, re.DOTALL)
            if match:
                return json.loads(match.group())
        except:
            pass
        return None
    
    def _opencl_fallback(self, description: str, view_types: List[str]) -> Tuple[str, float]:
        """Fallback на правила OpenCV если GPT не сработал"""
        
        description_lower = description.lower()
        
        # Анализируем описание
        if "асимметричная" in description_lower and "смещён" in description_lower:
            if "влево" in description_lower:
                if "Вид сбоку (справа)" in view_types:
                    return ("Вид сбоку (справа)", 75)
            if "вправо" in description_lower:
                if "Вид сбоку (слева)" in view_types:
                    return ("Вид сбоку (слева)", 75)
            if "Угловой вид" in view_types:
                return ("Угловой вид", 70)
        
        if "симметричная" in description_lower and "центр" in description_lower:
            if "Прямой вид" in view_types:
                return ("Прямой вид", 80)
        
        if "вертикальный" in description_lower:
            if "Вид сзади" in view_types:
                return ("Вид сзади", 65)
        
        if "малую часть" in description_lower:
            if "Угловой вид" in view_types:
                return ("Угловой вид", 65)
        
        # Default
        return (view_types[0] if view_types else "Прямой вид", 55)
    
    def _fallback(self, view_types: List[str], reason: str) -> Dict[str, Any]:
        """Fallback при ошибке"""
        return {
            "viewType": view_types[0] if view_types else "Прямой вид",
            "confidence": 20,
            "reasoning": f"Ошибка анализа: {reason}"
        }


# Глобальный экземпляр
furniture_classifier = FurnitureViewClassifier()

# Для обратной совместимости
yandex_art_client = furniture_classifier
yandex_vision_client = furniture_classifier