from services.yandex_art import yandex_art_client
from models import ClassificationResult, ViewType
from utils.storage import storage
from pathlib import Path


async def classify_images(session_id: str) -> list[ClassificationResult]:
    """
    Классифицирует все изображения в сессии.
    
    Returns:
        Список результатов классификации для каждого файла.
    """
    from config import get_settings
    settings = get_settings()
    
    session = storage.get_session(session_id)
    if not session:
        raise ValueError(f"Session {session_id} not found")
    
    results = []
    view_type_names = [vt.name for vt in session.settings.viewTypes]
    
    for uploaded_file in session.files:
        # Получаем путь к файлу
        file_path = storage.get_file_path(session_id, uploaded_file.filename)
        
        if not file_path:
            results.append(ClassificationResult(
                fileId=uploaded_file.id,
                viewType="Неопределённая",
                confidence=0,
                needsReview=True,
                reasoning="Файл не найден"
            ))
            continue
        
        # Классифицируем изображение
        try:
            classification = await yandex_art_client.classify_furniture_view(
                str(file_path),
                view_type_names
            )
            
            view_type = classification.get("viewType", "Прямой вид")
            confidence = classification.get("confidence", 0)
            reasoning = classification.get("reasoning", "")
            
            # Проверяем, что тип вида есть в справочнике
            matching_type = next(
                (vt for vt in session.settings.viewTypes if vt.name == view_type),
                None
            )
            
            if not matching_type:
                # Ищем наиболее похожий тип
                view_type = view_type_names[0] if view_type_names else "Прямой вид"
            
            results.append(ClassificationResult(
                fileId=uploaded_file.id,
                viewType=view_type,
                confidence=confidence,
                needsReview=confidence < 70,
                reasoning=reasoning
            ))
            
        except Exception as e:
            results.append(ClassificationResult(
                fileId=uploaded_file.id,
                viewType="Неопределённая",
                confidence=0,
                needsReview=True,
                reasoning=f"Ошибка классификации: {str(e)}"
            ))
    
    # Сохраняем результаты
    storage.save_classifications(session_id, results)
    
    return results