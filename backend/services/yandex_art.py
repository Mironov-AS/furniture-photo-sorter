import httpx
import json
import base64
from typing import Optional, Dict, Any
from config import get_settings


class YandexARTClient:
    """Клиент для Yandex ART API"""

    def __init__(self):
        self.settings = get_settings()
        self.api_key = self.settings.yandex_art_api_key
        self.model = self.settings.yandex_art_model
        self.base_url = "https://llm.api.cloud.yandex.net/foundationModels/v1/image"

    async def classify_furniture_view(
        self, 
        image_path: str, 
        view_types: list[str]
    ) -> Dict[str, Any]:
        """
        Классифицирует тип вида мягкой мебели на фотографии.
        
        Returns:
            dict с полями:
            - viewType: str - определённый тип вида
            - confidence: float - уверенность 0-100
            - reasoning: str - обоснование
        """
        # Читаем изображение и кодируем в base64
        with open(image_path, "rb") as f:
            image_data = base64.b64encode(f.read()).decode()
        
        # Формируем промпт для классификации
        view_types_str = ", ".join(view_types)
        prompt = f"""Проанализируй фотографию мягкой мебели (диван, кресло, пуф) и определи ракурс съёмки.

Классифицируй по одному из типов:
- {view_types_str}

Вероятные признаки для каждого типа:
- Прямой вид: видна фронтальная часть, подлокотники по бокам, спинка по центру
- Угловой вид: видна боковая часть, угол дивана, перспектива
- Вид сверху: верхняя часть сидений, видна вся площадь
- Вид сбоку (слева): боковая сторона, один подлокотник, ножки
- Вид сбоку (справа): аналогично слева, но справа
- Вид сзади: задняя спинка, отсутствие фронтального вида
- Вид снизу: нижняя часть, ножки, основание

Ответ верни СТРОГО в формате JSON без дополнительного текста:
{{"viewType": "Название типа", "confidence": число от 0 до 100, "reasoning": "Краткое обоснование выбора"}}
"""

        # Формируем сообщение для API
        messages = [
            {
                "role": "system",
                "text": "Ты — эксперт по анализу фотографий мягкой мебели. Всегда отвечай ТОЛЬКО валидным JSON."
            },
            {
                "role": "user",
                "attachments": [
                    {
                        "type": "image/jpeg",
                        "id": "photo1"
                    }
                ],
                "text": prompt
            }
        ]

        # Формируем request body
        request_body = {
            "model": self.model,
            "messages": messages,
            "attachments": [
                {
                    "id": "photo1",
                    "type": "image/jpeg",
                    "binaryContents": image_data
                }
            ]
        }

        headers = {
            "Authorization": f"Api-Key {self.api_key}",
            "Content-Type": "application/json"
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    f"{self.base_url}/completionAsync",
                    headers=headers,
                    json=request_body
                )
                
                if response.status_code != 200:
                    return self._fallback_result(view_types)
                
                result = response.json()
                
                # Получаем operation ID для асинхронного запроса
                operation_id = result.get("id")
                if not operation_id:
                    return self._fallback_result(view_types)
                
                # Ждём результат операции
                return await self._wait_for_operation(client, operation_id, headers, view_types)
                
        except Exception as e:
            print(f"Error calling Yandex ART API: {e}")
            return self._fallback_result(view_types)

    async def _wait_for_operation(
        self, 
        client: httpx.AsyncClient, 
        operation_id: str, 
        headers: dict,
        view_types: list[str],
        max_attempts: int = 30
    ) -> Dict[str, Any]:
        """Ожидает завершения асинхронной операции"""
        import asyncio
        
        for _ in range(max_attempts):
            await asyncio.sleep(2)
            
            try:
                response = await client.get(
                    f"{self.base_url}/operation/{operation_id}",
                    headers=headers
                )
                
                if response.status_code == 200:
                    result = response.json()
                    
                    if result.get("done", False):
                        response_data = result.get("response", {})
                        
                        # Парсим текстовый ответ от модели
                        text = response_data.get("message", {}).get("text", "")
                        
                        if text:
                            try:
                                # Пытаемся извлечь JSON из ответа
                                json_str = self._extract_json(text)
                                if json_str:
                                    parsed = json.loads(json_str)
                                    return {
                                        "viewType": parsed.get("viewType", view_types[0]),
                                        "confidence": float(parsed.get("confidence", 50)),
                                        "reasoning": parsed.get("reasoning", "")
                                    }
                            except json.JSONDecodeError:
                                pass
                        
                        return self._fallback_result(view_types)
                        
            except Exception as e:
                print(f"Error polling operation: {e}")
                await asyncio.sleep(2)
        
        return self._fallback_result(view_types)

    def _extract_json(self, text: str) -> Optional[str]:
        """Извлекает JSON из текста"""
        import re
        
        # Ищем JSON объект в тексте
        patterns = [
            r'\{[^{}]*"viewType"[^{}]*"confidence"[^{}]*\}',
            r'\{[^{}]*\}'
        ]
        
        for pattern in patterns:
            match = re.search(pattern, text)
            if match:
                try:
                    json.loads(match.group())
                    return match.group()
                except:
                    continue
        
        # Пробуем найти весь блок между { и }
        start = text.find('{')
        end = text.rfind('}')
        if start != -1 and end != -1:
            return text[start:end+1]
        
        return None

    def _fallback_result(self, view_types: list[str]) -> Dict[str, Any]:
        """Результат по умолчанию при ошибке API"""
        return {
            "viewType": view_types[0] if view_types else "Прямой вид",
            "confidence": 0,
            "reasoning": "Не удалось определить автоматически"
        }


# Глобальный экземпляр клиента
yandex_art_client = YandexARTClient()