from fastapi import APIRouter, UploadFile, File, HTTPException
from config import get_settings
from utils.storage import storage
from models import UploadedFile as UploadedFileModel

router = APIRouter(prefix="/api", tags=["upload"])
settings = get_settings()


@router.post("/upload/{session_id}")
async def upload_files(
    session_id: str,
    files: list[UploadFile] = File(...)
):
    """Загрузка файлов в сессию"""
    session = storage.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    uploaded_files = []
    errors = []
    
    for file in files:
        # Проверяем расширение
        ext = file.filename.split(".")[-1].lower() if "." in file.filename else ""
        allowed_extensions = {"jpg", "jpeg", "png", "webp"}
        
        if ext not in allowed_extensions:
            errors.append(f"{file.filename}: неподдерживаемый формат")
            continue
        
        # Читаем содержимое
        content = await file.read()
        
        # Проверяем размер
        max_size = settings.max_file_size_mb * 1024 * 1024
        if len(content) > max_size:
            errors.append(f"{file.filename}: превышен лимит размера ({settings.max_file_size_mb} МБ)")
            continue
        
        # Сохраняем файл
        try:
            uploaded_file = storage.save_file(session_id, content, file.filename)
            uploaded_files.append(uploaded_file)
        except Exception as e:
            errors.append(f"{file.filename}: ошибка сохранения")
    
    # Обновляем сессию
    session.files.extend(uploaded_files)
    storage.update_session(session)
    
    return {
        "uploaded": uploaded_files,
        "errors": errors,
        "total": len(session.files)
    }


@router.delete("/upload/{session_id}/{file_id}")
async def delete_file(session_id: str, file_id: str):
    """Удаление файла из сессии"""
    success = storage.delete_file(session_id, file_id)
    
    if not success:
        raise HTTPException(status_code=404, detail="Файл не найден")
    
    return {"success": True}


@router.get("/files/{session_id}")
async def list_files(session_id: str):
    """Получение списка файлов сессии"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    return {
        "files": session.files,
        "classifications": session.classifications
    }


@router.get("/files/{session_id}/{filename}")
async def get_file(session_id: str, filename: str):
    """Получение файла для превью"""
    from fastapi.responses import FileResponse
    
    file_path = storage.get_file_path(session_id, filename)
    
    if not file_path:
        raise HTTPException(status_code=404, detail="Файл не найден")
    
    # Определяем MIME тип
    mime_types = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp"
    }
    
    ext = file_path.suffix.lower()
    media_type = mime_types.get(ext, "application/octet-stream")
    
    return FileResponse(file_path, media_type=media_type)