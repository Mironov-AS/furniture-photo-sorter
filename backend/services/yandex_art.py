"""
Анализ фотографий мягкой мебели для определения ракурса съёмки.
Использует OpenCV для анализа геометрии, контраста, линий и композиции.
"""
import cv2
import numpy as np
from typing import Optional, Dict, Any, List, Tuple
from dataclasses import dataclass


@dataclass
class ViewAnalysis:
    """Результат анализа изображения"""
    view_type: str
    confidence: float
    reasoning: str
    aspect_ratio: float
    dominant_direction: str  # 'horizontal', 'vertical', 'square'
    object_position: str    # 'left', 'center', 'right', 'top', 'bottom'
    contrast_score: float
    symmetry_score: float   # Насколько симметрично изображение
    edge_direction: str     # 'vertical', 'horizontal', 'diagonal'


class FurnitureViewClassifier:
    """
    Классификатор ракурсов мягкой мебели на основе компьютерного зрения.
    
    Анализирует:
    - Соотношение сторон изображения
    - Позицию основного объекта в кадре
    - Контраст и распределение яркости
    - Направление доминирующих линий (edge detection)
    - Симметрию изображения
    """
    
    def __init__(self):
        # Размер для анализа
        self.analysis_size = (640, 480)
        
    def analyze(self, image_path: str, view_types: List[str]) -> Dict[str, Any]:
        """
        Анализирует изображение и определяет тип ракурса.
        
        Returns:
            dict с полями:
            - viewType: str - определённый тип вида
            - confidence: float - уверенность 0-100
            - reasoning: str - обоснование
        """
        try:
            # Читаем изображение
            img = cv2.imread(image_path)
            if img is None:
                return self._fallback(view_types, "Не удалось прочитать изображение")
            
            # Анализируем изображение
            analysis = self._analyze_image(img)
            
            # Определяем тип ракурса
            view_type, confidence, reasoning = self._determine_view_type(
                analysis, view_types
            )
            
            print(f"[CV] ratio={analysis.aspect_ratio:.2f}, "
                  f"edges={analysis.edge_direction}, "
                  f"symmetry={analysis.symmetry_score:.2f}, "
                  f"→ {view_type} ({confidence}%)")
            
            return {
                "viewType": view_type,
                "confidence": confidence,
                "reasoning": reasoning,
                "_analysis": {
                    "aspect_ratio": round(analysis.aspect_ratio, 2),
                    "edge_direction": analysis.edge_direction,
                    "symmetry": round(analysis.symmetry_score, 2),
                    "position": analysis.object_position
                }
            }
            
        except Exception as e:
            print(f"[CV] Error: {e}")
            return self._fallback(view_types, str(e))
    
    def _analyze_image(self, img: np.ndarray) -> ViewAnalysis:
        """Комплексный анализ изображения"""
        
        # 1. Соотношение сторон
        height, width = img.shape[:2]
        aspect_ratio = width / height
        
        if aspect_ratio > 1.3:
            dominant_direction = 'horizontal'
        elif aspect_ratio < 0.7:
            dominant_direction = 'vertical'
        else:
            dominant_direction = 'square'
        
        # 2. Анализ позиции и размера объекта
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        object_info = self._find_object_info(gray, width, height)
        
        # 3. Анализ контраста
        contrast_score = self._calculate_contrast(gray)
        
        # 4. Анализ доминирующих линий (edge direction)
        edge_direction = self._analyze_edges(img)
        
        # 5. Анализ симметрии
        symmetry_score = self._analyze_symmetry(gray, width, height)
        
        # 6. Определяем тип вида
        view_type = self._classify_view(
            aspect_ratio, 
            object_info['position'],
            object_info['size_ratio'],
            edge_direction,
            symmetry_score
        )
        
        return ViewAnalysis(
            view_type=view_type,
            confidence=0,
            reasoning="",
            aspect_ratio=aspect_ratio,
            dominant_direction=dominant_direction,
            object_position=object_info['position'],
            contrast_score=contrast_score,
            symmetry_score=symmetry_score,
            edge_direction=edge_direction
        )
    
    def _find_object_info(self, gray: np.ndarray, width: int, height: int) -> Dict:
        """Находит информацию об объекте в кадре"""
        
        # Размытие и порог
        blurred = cv2.GaussianBlur(gray, (21, 21), 0)
        _, thresh = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        
        # Контуры
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        if not contours:
            return {'position': 'center', 'size_ratio': 0.5}
        
        # Самый большой контур
        largest = max(contours, key=cv2.contourArea)
        x, y, w, h = cv2.boundingRect(largest)
        
        # Размер относительно кадра
        size_ratio = (w * h) / (width * height)
        
        # Центр объекта
        center_x = x + w // 2
        center_y = y + h // 2
        
        rel_x = center_x / width
        rel_y = center_y / height
        
        # Позиция
        if rel_x < 0.35:
            h_pos = "left"
        elif rel_x > 0.65:
            h_pos = "right"
        else:
            h_pos = "center"
        
        if rel_y < 0.35:
            v_pos = "top"
        elif rel_y > 0.65:
            v_pos = "bottom"
        else:
            v_pos = "middle"
        
        # Если объект узкий по вертикали - это может быть боковой вид
        if w / width < 0.6 and h / height > 0.3:
            return {'position': h_pos, 'size_ratio': size_ratio}
        
        return {'position': h_pos, 'size_ratio': size_ratio}
    
    def _calculate_contrast(self, gray: np.ndarray) -> float:
        """Вычисляет контраст изображения (0-1)"""
        std = np.std(gray)
        return min(1.0, std / 128.0)
    
    def _analyze_edges(self, img: np.ndarray) -> str:
        """Анализирует направление доминирующих линий"""
        
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        
        # Edge detection
        edges = cv2.Canny(gray, 50, 150)
        
        # Hough lines для определения направления
        lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=50, minLineLength=30, maxLineGap=10)
        
        if lines is None or len(lines) < 5:
            # Мало линий - анализируем градиент
            sobelx = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=5)
            sobely = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=5)
            
            var_x = np.var(sobelx)
            var_y = np.var(sobely)
            
            if var_x > var_y * 1.5:
                return 'horizontal'
            elif var_y > var_x * 1.5:
                return 'vertical'
            else:
                return 'mixed'
        
        # Анализируем углы линий
        angles = []
        for line in lines[:100]:  # Берем первые 100 линий
            x1, y1, x2, y2 = line[0]
            angle = np.abs(np.arctan2(y2 - y1, x2 - x1) * 180 / np.pi)
            angles.append(angle)
        
        vertical_count = sum(1 for a in angles if (a > 80 or a < 10))
        horizontal_count = sum(1 for a in angles if (40 < a < 50 or 130 < a < 140))
        
        if vertical_count > horizontal_count * 1.5:
            return 'vertical'
        elif horizontal_count > vertical_count * 1.5:
            return 'horizontal'
        else:
            return 'mixed'
    
    def _analyze_symmetry(self, gray: np.ndarray, width: int, height: int) -> float:
        """Анализирует симметрию изображения (0-1, где 1 = идеальная симметрия)"""
        
        # Левая и правая половины
        mid = width // 2
        left = gray[:, :mid]
        right = cv2.flip(gray[:, mid:], 1)
        
        # Ресайз для сравнения
        left_resized = cv2.resize(left, (100, 100))
        right_resized = cv2.resize(right, (100, 100))
        
        # Разница
        diff = np.mean(np.abs(left_resized.astype(float) - right_resized.astype(float)))
        
        # Нормализуем (0 = полная асимметрия, 255 = идеальная симметрия)
        symmetry = 1 - (diff / 128.0)
        
        return max(0, min(1, symmetry))
    
    def _classify_view(
        self,
        aspect_ratio: float,
        object_position: str,
        object_size_ratio: float,
        edge_direction: str,
        symmetry_score: float
    ) -> str:
        """Классифицирует ракурс по всем признакам"""
        
        # 1. Очень горизонтальное и симметричное = прямой вид
        if aspect_ratio > 1.4 and symmetry_score > 0.3:
            return "Прямой вид"
        
        # 2. Очень вертикальное и несимметричное = боковой вид
        if aspect_ratio < 0.8 and symmetry_score < 0.4:
            if object_position == "right":
                return "Вид сбоку (слева)"  # Смотрим слева = объект справа
            elif object_position == "left":
                return "Вид сбоку (справа)"
            else:
                return "Вид сбоку (слева)"
        
        # 3. Узкий объект относительно ширины = боковой вид
        if object_size_ratio < 0.5 and aspect_ratio > 1.0:
            if object_position == "right":
                return "Вид сбоку (слева)"
            elif object_position == "left":
                return "Вид сбоку (справа)"
        
        # 4. Вертикальные линии = вид сбоку или угловой
        if edge_direction == 'vertical' and symmetry_score < 0.5:
            return "Угловой вид"
        
        # 5. Горизонтальные линии = прямой вид
        if edge_direction == 'horizontal' and symmetry_score > 0.2:
            return "Прямой вид"
        
        # 6. Объект смещен = угловой вид
        if object_position in ['left', 'right'] and aspect_ratio > 1.0:
            return "Угловой вид"
        
        # 7. По умолчанию
        if aspect_ratio > 1.3:
            return "Прямой вид"
        elif aspect_ratio < 0.8:
            return "Вид сзади"
        else:
            return "Прямой вид"
    
    def _determine_view_type(
        self,
        analysis: ViewAnalysis,
        view_types: List[str]
    ) -> Tuple[str, float, str]:
        """Определяет финальный тип ракурса с уверенностью"""
        
        base_type = analysis.view_type
        reasons = []
        confidence = 50.0
        
        # Повышаем уверенность на основе факторов
        if analysis.aspect_ratio > 1.4:
            confidence += 10
            reasons.append(f"горизонтальный формат ({analysis.aspect_ratio:.1f})")
        elif analysis.aspect_ratio < 0.8:
            confidence += 10
            reasons.append(f"вертикальный формат ({analysis.aspect_ratio:.1f})")
        
        if analysis.symmetry_score > 0.4:
            confidence += 15
            reasons.append("высокая симметрия")
        elif analysis.symmetry_score < 0.3:
            confidence += 10
            reasons.append("асимметричная композиция")
        
        if analysis.object_position != "center":
            confidence += 5
            reasons.append(f"объект {analysis.object_position}")
        
        if analysis.edge_direction == 'vertical':
            confidence += 5
            reasons.append("вертикальные линии")
        elif analysis.edge_direction == 'horizontal':
            confidence += 5
            reasons.append("горизонтальные линии")
        
        confidence = min(90, max(45, confidence))
        
        # Проверяем что тип есть в списке
        if base_type in view_types:
            final_type = base_type
        else:
            final_type = "Прямой вид"
            confidence = 30
        
        reason = f"Признаки: {', '.join(reasons)}" if reasons else "Анализ геометрии кадра"
        
        return final_type, confidence, reason
    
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