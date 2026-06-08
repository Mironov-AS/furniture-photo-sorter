"""
Анализ фотографий мягкой мебели для определения ракурса съёмки.
Использует OpenCV + OpenRouter Vision AI для точной классификации.
"""
import cv2
import numpy as np
import httpx
import json
import asyncio
import base64
import os
from typing import Optional, Dict, Any, List, Tuple
from dataclasses import dataclass
from config import get_settings


@dataclass
class ImageFeatures:
    """Характеристики изображения"""
    aspect_ratio: float
    object_width_ratio: float
    object_height_ratio: float
    object_center_x: float
    object_center_y: float
    symmetry_score: float
    edge_direction: str
    brightness_distribution: str
    dominant_colors: List[tuple]


class FurnitureViewClassifier:
    """
    Классификатор ракурсов мягкой мебели.
    Использует OpenRouter Vision API для точной классификации.
    Fallback на OpenCV + YandexGPT если Vision недоступен.
    """
    
    def __init__(self):
        self.settings = get_settings()
        self.openrouter_key = os.environ.get("OPENROUTER_API_KEY", "")
        self.yandex_key = self.settings.yandex_art_api_key
        
    def analyze(self, image_path: str, view_types: List[str]) -> Dict[str, Any]:
        """Анализирует изображение и определяет тип ракурса."""
        try:
            # 1. Пробуем OpenRouter Vision
            if self.openrouter_key:
                result = self._classify_with_vision(image_path, view_types)
                if result:
                    print(f"[Vision] {result['viewType']} ({result['confidence']}%)")
                    return result
            
            # 2. Fallback на OpenCV + YandexGPT
            return self._analyze_opencv(image_path, view_types)
            
        except Exception as e:
            print(f"[Classifier] Error: {e}")
            return self._fallback(view_types, str(e))
    
    def _classify_with_vision(self, image_path: str, view_types: List[str]) -> Optional[Dict[str, Any]]:
        """Классифицирует через OpenRouter Vision API"""
        
        view_types_str = ", ".join(view_types)
        
        # Читаем изображение и кодируем в base64
        with open(image_path, "rb") as f:
            img_b64 = base64.b64encode(f.read()).decode()
        
        # Полный base64
        img_data = f"data:image/jpeg;base64,{img_b64}"
        
        prompt = f"""Classify this sofa photo view angle.
Types: {view_types_str}

RULES:
- Прямой вид: front view, both armrests equal, symmetrical
- Угловой вид: corner angle, one armrest larger/closer
- Вид сверху: top-down like floor plan
- Вид сбоку: side only, no front visible
- Вид сзади: back only

If both armrests visible and same size = Прямой вид
If one armrest larger = Угловой вид
If only long side visible = Вид сбоку

JSON only: {{"viewType": "type", "confidence": 0-100}}"""
        
        try:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            result = loop.run_until_complete(
                self._call_openrouter_vision(prompt, img_data, view_types)
            )
            loop.close()
            return result
        except Exception as e:
            print(f"[Vision] OpenRouter error: {e}")
            return None
    
    async def _call_openrouter_vision(
        self, 
        prompt: str, 
        image_data: str,
        view_types: List[str]
    ) -> Optional[Dict[str, Any]]:
        """Вызывает OpenRouter API с vision"""
        
        headers = {
            "Authorization": f"Bearer {self.openrouter_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://furniture-sorter.example.com",
            "X-Title": "Furniture Sorter"
        }
        
        payload = {
            "model": "openai/gpt-4o-mini",
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {"type": "image_url", "image_url": {"url": image_data}}
                    ]
                }
            ],
            "max_tokens": 100,
            "temperature": 0.1
        }
        
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers=headers,
                json=payload
            )
            
            if resp.status_code != 200:
                print(f"[Vision] HTTP {resp.status_code}: {resp.text[:200]}")
                return None
            
            data = resp.json()
            content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
            
            # Парсим JSON
            try:
                result = json.loads(content)
                view_type = result.get("viewType", "")
                confidence = result.get("confidence", 50)
                
                # Проверяем что тип есть в списке
                matching = next((vt for vt in view_types if vt.lower() in view_type.lower()), None)
                if matching:
                    return {
                        "viewType": matching,
                        "confidence": confidence,
                        "reasoning": f"Vision AI: {content[:100]}"
                    }
            except json.JSONDecodeError:
                # Ищем тип в тексте
                for vt in view_types:
                    if vt.lower() in content.lower():
                        return {
                            "viewType": vt,
                            "confidence": 70,
                            "reasoning": f"Vision AI определил: {content[:100]}"
                        }
        
        return None
    
    def _analyze_opencv(self, image_path: str, view_types: List[str]) -> Dict[str, Any]:
        """Fallback на OpenCV + YandexGPT"""
        
        img = cv2.imread(image_path)
        if img is None:
            return self._fallback(view_types, "Не удалось прочитать изображение")
        
        features = self._extract_features(img)
        description = self._generate_description(features)
        
        # Пытаемся использовать YandexGPT
        view_type, confidence = self._classify_with_yandex(description, view_types)
        
        print(f"[CV+YGPT] features: ratio={features.aspect_ratio:.2f}, "
              f"sym={features.symmetry_score:.2f}, edges={features.edge_direction}")
        print(f"[CV+YGPT] → {view_type} ({confidence}%)")
        
        return {
            "viewType": view_type,
            "confidence": confidence,
            "reasoning": f"Анализ: {description}",
            "_features": {
                "aspect_ratio": round(features.aspect_ratio, 2),
                "symmetry": round(features.symmetry_score, 2),
                "edge_direction": features.edge_direction
            }
        }
    
    def _extract_features(self, img: np.ndarray) -> ImageFeatures:
        """Извлекает признаки изображения через OpenCV"""
        
        height, width = img.shape[:2]
        aspect_ratio = width / height
        
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        
        # Находим объект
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
        
        symmetry_score = self._analyze_symmetry(gray, width, height)
        edge_direction = self._analyze_edges(img)
        brightness = self._analyze_brightness(gray, height)
        
        return ImageFeatures(
            aspect_ratio=aspect_ratio,
            object_width_ratio=obj_width_ratio,
            object_height_ratio=obj_height_ratio,
            object_center_x=obj_center_x,
            object_center_y=obj_center_y,
            symmetry_score=symmetry_score,
            edge_direction=edge_direction,
            brightness_distribution=brightness,
            dominant_colors=[]
        )
    
    def _analyze_symmetry(self, gray: np.ndarray, width: int, height: int) -> float:
        """Анализирует горизонтальную симметрию"""
        mid = width // 2
        left = gray[:, :mid]
        right = cv2.flip(gray[:, mid:], 1)
        left_resized = cv2.resize(left, (100, 100))
        right_resized = cv2.resize(right, (100, 100))
        diff = np.mean(np.abs(left_resized.astype(float) - right_resized.astype(float)))
        return float(max(0, min(1, 1 - diff / 128.0)))
    
    def _analyze_edges(self, img: np.ndarray) -> str:
        """Определяет направление доминирующих линий"""
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        edges = cv2.Canny(gray, 50, 150)
        lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=50, minLineLength=30, maxLineGap=10)
        
        if lines is None or len(lines) < 5:
            sobelx = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=5)
            sobely = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=5)
            var_x, var_y = float(np.var(sobelx)), float(np.var(sobely))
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
    
    def _generate_description(self, features: ImageFeatures) -> str:
        """Генерирует текстовое описание для GPT"""
        
        parts = []
        
        if features.aspect_ratio > 1.5:
            parts.append("горизонтальное широкоформатное")
        elif features.aspect_ratio < 0.7:
            parts.append("вертикальное")
        else:
            parts.append("квадратное/стандартное")
        
        if features.symmetry_score > 0.6:
            parts.append("симметричная композиция")
        elif features.symmetry_score < 0.3:
            parts.append("асимметричная композиция")
        else:
            parts.append("частично симметричная")
        
        if abs(features.object_center_x - 0.5) < 0.1:
            parts.append("объект в центре")
        elif features.object_center_x < 0.4:
            parts.append("объект слева")
        else:
            parts.append("объект справа")
        
        if features.edge_direction == 'vertical':
            parts.append("вертикальные линии")
        elif features.edge_direction == 'horizontal':
            parts.append("горизонтальные линии")
        
        return "; ".join(parts)
    
    def _classify_with_yandex(self, description: str, view_types: List[str]) -> Tuple[str, float]:
        """Классифицирует через YandexGPT"""
        
        view_types_str = ", ".join(view_types)
        
        prompt = f"""Фото мягкой мебели. Определи ракурс.
Доступные типы: {view_types_str}
Описание: {description}

Правила:
- Прямой вид: симметричная, центр
- Угловой вид: асимметричная или частично симметричная
- Вид сбоку: вертикальные линии, объект смещён

Ответ JSON:
{{"viewType": "Название", "confidence": 0-100}}
"""
        
        try:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            result = loop.run_until_complete(self._call_yandex(prompt))
            loop.close()
            
            if result:
                return result['viewType'], result['confidence']
        except Exception as e:
            print(f"[Yandex] Error: {e}")
        
        return self._simple_fallback(description, view_types)
    
    async def _call_yandex(self, prompt: str) -> Optional[Dict[str, Any]]:
        """Вызывает YandexGPT API"""
        
        headers = {
            "Authorization": f"Api-Key {self.yandex_key}",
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
                {"role": "system", "text": "Отвечай ТОЛЬКО JSON."},
                {"role": "user", "text": prompt}
            ]
        }
        
        async with httpx.AsyncClient(timeout=60.0) as client:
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
            
            for _ in range(10):
                await asyncio.sleep(3)
                status = await client.get(
                    f"https://operation.api.cloud.yandex.net/operations/{op_id}",
                    headers=headers
                )
                data = status.json()
                
                if data.get("done"):
                    alternatives = data.get("response", {}).get("alternatives", [])
                    if alternatives:
                        text = alternatives[0].get("message", {}).get("text", "")
                        try:
                            return json.loads(text)
                        except:
                            pass
                    break
        
        return None
    
    def _simple_fallback(self, description: str, view_types: List[str]) -> Tuple[str, float]:
        """Простой fallback на основе правил"""
        
        desc = description.lower()
        
        if "асимметричная" in desc:
            if "слева" in desc:
                return ("Вид сбоку (справа)", 65)
            elif "справа" in desc:
                return ("Вид сбоку (слева)", 65)
            return ("Угловой вид", 60)
        
        if "вертикальные линии" in desc and "симметричная" in desc:
            return ("Прямой вид", 70)
        
        return (view_types[0] if view_types else "Прямой вид", 55)
    
    def _fallback(self, view_types: List[str], reason: str) -> Dict[str, Any]:
        """Fallback при ошибке"""
        return {
            "viewType": view_types[0] if view_types else "Прямой вид",
            "confidence": 20,
            "reasoning": f"Ошибка: {reason}"
        }
    
    # Алиас для обратной совместимости
    def classify_furniture_view(self, image_path: str, view_types: List[str]) -> Dict[str, Any]:
        return self.analyze(image_path, view_types)


# Глобальный экземпляр
furniture_classifier = FurnitureViewClassifier()

# Алиасы
yandex_art_client = furniture_classifier
yandex_vision_client = furniture_classifier