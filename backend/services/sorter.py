from models import Session, ViewType, UploadedFile
from utils.storage import storage
from typing import Any, Dict, List
import zipfile
from pathlib import Path


def sort_and_rename(
    session: Session,
    files: List[UploadedFile]
) -> Dict[str, Dict[str, Any]]:
    """
    Сортирует файлы по типам видов в порядке шаблона и генерирует новые имена.
    
    Returns:
        Dict с fileId -> {oldName, newName, viewType, sortOrder}
    """
    # Группируем файлы по типам видов
    grouped: Dict[str, List[str]] = {}
    
    for file in files:
        view_type = file.viewType or "Без типа"
        if view_type not in grouped:
            grouped[view_type] = []
        grouped[view_type].append(file.id)
    
    # Получаем порядок видов из шаблона
    sorted_view_types = sorted(
        session.settings.viewTypes,
        key=lambda vt: vt.order
    )
    
    # Формируем результат
    result: Dict[str, Dict[str, str]] = {}
    global_counter = 0  # Один общий счётчик для всех файлов
    
    # Сначала проходим по типам в порядке шаблона
    for view_type in sorted_view_types:
        file_ids = grouped.get(view_type.name, [])
        
        for file_id in file_ids:
            file = next((f for f in files if f.id == file_id), None)
            if not file:
                continue
            
            global_counter += 1
            ext = Path(file.originalName).suffix.lower()
            
            new_name = _generate_filename(
                article=session.settings.article if session.settings.includeArticle else "",
                number=global_counter,
                view_type=view_type.name if session.settings.includeViewType else "",
                separator=session.settings.separator.value,
                extension=ext
            )
            
            result[file_id] = {
                "oldName": file.filename,
                "newName": new_name,
                "viewType": view_type.name,
                "sortOrder": global_counter
            }
    
    # Добавляем файлы без типа в конец
    for file in files:
        if not file.viewType or file.viewType == "Неопределённая" or file.viewType == "Без типа":
            if file.id not in result:
                global_counter += 1
                ext = Path(file.originalName).suffix.lower()
                result[file.id] = {
                    "oldName": file.filename,
                    "newName": _generate_filename(
                        article=session.settings.article if session.settings.includeArticle else "",
                        number=global_counter,
                        view_type="",
                        separator=session.settings.separator.value,
                        extension=ext
                    ),
                    "viewType": "Без типа",
                    "sortOrder": global_counter
                }
    
    return result


def _generate_filename(
    article: str,
    number: int,
    view_type: str,
    separator: str,
    extension: str
) -> str:
    """Генерирует имя файла по шаблону"""
    num_str = f"{number:02d}"
    
    parts = []
    
    if article:
        parts.append(article)
    
    parts.append(num_str)
    
    # Добавляем тип вида только если он указан и не пустой
    if view_type and view_type.strip():
        view_type_clean = view_type.replace("(", "").replace(")", "").strip()
        view_type_slug = view_type_clean.replace(" ", separator)
        if view_type_slug:
            parts.append(view_type_slug)
    
    return f"{separator.join(parts)}{extension}"


def _get_color_name(session: Session, color_id: str) -> str:
    """Получает имя цвета по ID"""
    for color in session.settings.colors:
        if color.id == color_id:
            return color.name
    return ""


def create_zip_archive(session: Session, file_mapping: Dict[str, Dict[str, Any]]) -> str:
    """
    Создаёт ZIP архив с отсортированными и переименованными файлами.
    Если включена группировка по цветам — создаёт папки по цветам.
    
    Returns:
        Путь к созданному ZIP файлу.
    """
    from config import get_settings
    settings = get_settings()
    
    output_dir = Path(settings.upload_dir).parent / "results"
    output_dir.mkdir(parents=True, exist_ok=True)
    
    zip_path = output_dir / f"{session.id}.zip"
    
    # Сортируем по sortOrder
    sorted_mappings = sorted(
        file_mapping.items(),
        key=lambda x: x[1].get("sortOrder", 0)
    )
    
    # Собираем colorId для каждого file_id из сессии
    file_color_map: Dict[str, str] = {}
    for file in session.files:
        file_color_map[file.id] = file.colorId
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for file_id, mapping in sorted_mappings:
            file_path = storage.get_file_path(session.id, mapping["oldName"])
            
            if file_path and file_path.exists():
                color_id = file_color_map.get(file_id, "")
                color_name = _get_color_name(session, color_id)
                
                # Если включена группировка по цветам и цвет указан — кладём в папку
                if session.settings.groupByColor and color_name:
                    arcname = f"{color_name}/{mapping['newName']}"
                else:
                    arcname = mapping["newName"]
                
                zipf.write(file_path, arcname)
    
    return str(zip_path)
