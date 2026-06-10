from fastapi import APIRouter, UploadFile, File, HTTPException, Form
from config import get_settings
from utils.storage import storage
from models import UploadedFile as UploadedFileModel, ColorInfo
from services.color_analyzer import detect_dominant_color, find_best_color_match

router = APIRouter(prefix="/api", tags=["upload"])
settings = get_settings()


@router.post("/upload/{session_id}")
async def upload_files(
    session_id: str,
    files: list[UploadFile] = File(...),
    default_view_type: str = Form("")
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
            if default_view_type:
                uploaded_file.viewType = default_view_type

            # Автоматическое определение цвета через CV
            try:
                color_result = detect_dominant_color(content)
                if color_result:
                    uploaded_file.suggestedColor = ColorInfo(
                        name=color_result["name"],
                        rgb=color_result["rgb"],
                        confidence=color_result["confidence"],
                    )
                    # Автоназначаем цвет если есть точное совпадение в сессии
                    matched_id = find_best_color_match(
                        color_result["name"], session.settings.colors
                    )
                    if matched_id:
                        uploaded_file.colorId = matched_id
            except Exception:
                pass  # CV — опционально, не ломаем загрузку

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


@router.put("/files/{session_id}/{file_id}")
async def update_file(
    session_id: str,
    file_id: str,
    data: dict
):
    """Обновление файла (тип вида, порядок, цвет)"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    view_type = data.get("view_type", "")
    order = data.get("order", 0)
    color_id = data.get("color_id", None)
    
    for file in session.files:
        if file.id == file_id:
            if view_type:
                file.viewType = view_type
            if order > 0:
                file.order = order
            if color_id is not None:
                file.colorId = color_id
            break
    
    storage.update_session(session)
    
    return {"success": True}


@router.get("/files/preview/{filename}")
async def get_file_preview(filename: str):
    """Получение превью файла по имени"""
    from fastapi.responses import FileResponse
    
    # Ищем файл во всех директориях сессий
    uploads_dir = storage.uploads_dir
    
    if not uploads_dir.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")
    
    for session_dir in uploads_dir.iterdir():
        if session_dir.is_dir():
            file_path = session_dir / filename
            if file_path.exists():
                ext = file_path.suffix.lower()
                mime_types = {
                    ".jpg": "image/jpeg",
                    ".jpeg": "image/jpeg",
                    ".png": "image/png",
                    ".webp": "image/webp"
                }
                return FileResponse(file_path, media_type=mime_types.get(ext, "application/octet-stream"))
    
    raise HTTPException(status_code=404, detail="Файл не найден")