from fastapi import APIRouter, HTTPException
from utils.storage import storage
from services.classifier import classify_images
from models import ClassificationResult

router = APIRouter(prefix="/api", tags=["classify"])


@router.post("/classify/{session_id}")
async def start_classification(session_id: str):
    """Запуск классификации изображений"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    if not session.files:
        raise HTTPException(status_code=400, detail="Нет файлов для классификации")
    
    # Устанавливаем флаг классификации
    session.isClassifying = True
    storage.update_session(session)
    
    # Запускаем классификацию (в фоне)
    try:
        results = await classify_images(session_id)
        return {
            "status": "completed",
            "results": results
        }
    except Exception as e:
        session.isClassifying = False
        storage.update_session(session)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/classify/status/{session_id}")
async def get_classification_status(session_id: str):
    """Получение статуса классификации"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    return {
        "isClassifying": session.isClassifying,
        "results": session.classifications,
        "total": len(session.files),
        "classified": len([c for c in session.classifications if c.confidence > 0])
    }


@router.put("/classify/{session_id}/{file_id}")
async def update_classification(
    session_id: str,
    file_id: str,
    view_type: str
):
    """Обновление метки классификации для файла"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    # Находим и обновляем классификацию
    updated_classification = None
    for i, classification in enumerate(session.classifications):
        if classification.fileId == file_id:
            # Создаём новый объект с обновлёнными значениями
            session.classifications[i] = ClassificationResult(
                fileId=classification.fileId,
                viewType=view_type,
                confidence=100,  # Ручная корректировка = 100%
                needsReview=False,
                reasoning="Скорректировано вручную"
            )
            updated_classification = session.classifications[i]
            break
    
    if not updated_classification:
        raise HTTPException(status_code=404, detail="Классификация не найдена")
    
    storage.update_session(session)
    
    return {"success": True, "classification": updated_classification}


@router.put("/classify/batch/{session_id}")
async def batch_update_classifications(
    session_id: str,
    file_ids: list[str],
    view_type: str
):
    """Групповое обновление меток классификации"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    updated_count = 0
    for classification in session.classifications:
        if classification.fileId in file_ids:
            classification.viewType = view_type
            classification.needsReview = False
            classification.confidence = 100
            updated_count += 1
    
    storage.update_session(session)
    
    return {"success": True, "updatedCount": updated_count}