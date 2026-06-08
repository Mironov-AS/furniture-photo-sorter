from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from utils.storage import storage
from services.sorter import sort_and_rename, create_zip_archive
from models import ProcessingResponse

router = APIRouter(prefix="/api", tags=["process"])


@router.post("/process/{session_id}")
async def process_session(session_id: str):
    """Обработка файлов и создание ZIP архива"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    if not session.files:
        raise HTTPException(status_code=400, detail="Нет файлов для обработки")
    
    if not session.classifications:
        raise HTTPException(status_code=400, detail="Классификация не выполнена")
    
    # Проверяем, что все файлы классифицированы
    unclassified = [f for f in session.files 
                     if not any(c.fileId == f.id for c in session.classifications)]
    
    if unclassified:
        raise HTTPException(
            status_code=400, 
            detail=f"Не классифицировано {len(unclassified)} файлов"
        )
    
    session.isProcessing = True
    storage.update_session(session)
    
    try:
        # Сортируем и переименовываем
        file_mapping = sort_and_rename(
            session,
            session.classifications,
            session.files
        )
        
        # Создаём ZIP
        zip_path = create_zip_archive(session, file_mapping)
        
        session.isProcessing = False
        storage.update_session(session)
        
        return ProcessingResponse(
            sessionId=session_id,
            status="completed",
            zipPath=f"/api/download/{session_id}"
        )
        
    except Exception as e:
        session.isProcessing = False
        storage.update_session(session)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/download/{session_id}")
async def download_result(session_id: str):
    """Скачивание ZIP архива"""
    zip_path = storage.get_result_zip_path(session_id)
    
    if not zip_path:
        raise HTTPException(status_code=404, detail="Архив не найден")
    
    return FileResponse(
        zip_path,
        media_type="application/zip",
        filename=f"furniture-photos-{session_id[:8]}.zip"
    )