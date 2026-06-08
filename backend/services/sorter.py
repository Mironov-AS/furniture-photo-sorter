from models import Session, ViewType, UploadedFile
from utils.storage import storage
from typing import Dict, List
import os
import zipfile
from pathlib import Path


def sort_and_rename(
    session: Session,
    files: List[UploadedFile]
) -> Dict[str, Dict[str, str]]:
    """
    Сортирует файлы по типам видов и генерирует новые имена.
    
    Returns:
        Dict с fileId -> {oldName, newName, viewType}
    """
    # Группируем файлы по типам видов
    grouped: Dict[str, List[str]] = {}  # viewType -> [fileIds]
    
    for file in files:
        if file.viewType and file.viewType != "Неопределённая":
            if file.viewType not in grouped:
                grouped[file.viewType] = []
            grouped[file.viewType].append(file.id)
    
    # Сортируем типы видов по порядку из настроек
    sorted_view_types = sorted(
        session.settings.viewTypes,
        key=lambda vt: vt.order
    )
    
    # Формируем результат
    result: Dict[str, Dict[str, str]] = {}
    counter: Dict[str, int] = {}
    
    for view_type in sorted_view_types:
        file_ids = grouped.get(view_type.name, [])
        counter[view_type.name] = 1
        
        for file_id in file_ids:
            file = next((f for f in files if f.id == file_id), None)
            if not file:
                continue
            
            # Генерируем номер
            num = counter[view_type.name]
            counter[view_type.name] += 1
            
            # Получаем расширение
            ext = Path(file.originalName).suffix.lower()
            
            # Формируем новое имя
            new_name = _generate_filename(
                article=session.settings.article if session.settings.includeArticle else "",
                number=num,
                view_type=view_type.name,
                separator=session.settings.separator.value,
                extension=ext
            )
            
            result[file_id] = {
                "oldName": file.originalName,
                "newName": new_name,
                "viewType": view_type.name
            }
    
    # Добавляем файлы без типа (без переименования)
    for file in files:
        if not file.viewType or file.viewType == "Неопределённая":
            if file.id not in result:
                result[file.id] = {
                    "oldName": file.originalName,
                    "newName": file.originalName,
                    "viewType": "Без типа"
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
    # Номер в формате 01, 02, ...
    num_str = f"{number:02d}"
    
    # Тип вида (очищаем от скобок и заменяем пробелы)
    view_type_clean = view_type.replace("(", "").replace(")", "").strip()
    view_type_slug = view_type_clean.replace(" ", separator)
    
    # Собираем имя
    parts = []
    
    if article:
        parts.append(article)
    
    parts.append(num_str)
    parts.append(view_type_slug)
    
    return f"{separator.join(parts)}{extension}"


def create_zip_archive(session: Session, file_mapping: Dict[str, Dict[str, str]]) -> str:
    """
    Создаёт ZIP архив с отсортированными и переименованными файлами.
    Файлы группируются по папкам с типом вида.
    
    Returns:
        Путь к созданному ZIP файлу.
    """
    from config import get_settings
    settings = get_settings()
    
    output_dir = Path(settings.upload_dir).parent / "results"
    output_dir.mkdir(parents=True, exist_ok=True)
    
    zip_path = output_dir / f"{session.id}.zip"
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for file_id, mapping in file_mapping.items():
            file_path = storage.get_file_path(session.id, mapping["oldName"])
            
            if file_path and file_path.exists():
                # Создаём папку по типу вида
                folder_name = mapping["viewType"]
                zipf.write(file_path, f"{folder_name}/{mapping['newName']}")
    
    return str(zip_path)