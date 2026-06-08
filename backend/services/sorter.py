from models import Session, ClassificationResult, ViewType, UploadedFile
from utils.storage import storage
from typing import Dict, List
import os
import zipfile
from pathlib import Path


def sort_and_rename(
    session: Session,
    classifications: List[ClassificationResult],
    files: List[UploadedFile]
) -> Dict[str, Dict[str, str]]:
    """
    Сортирует файлы по типам видов и генерирует новые имена.
    
    Returns:
        Dict с fileId -> {oldName, newName, viewType}
    """
    # Создаём маппинг fileId -> ClassificationResult
    class_map = {c.fileId: c for c in classifications}
    
    # Группируем файлы по типам видов
    grouped: Dict[str, List[str]] = {}  # viewType -> [fileIds]
    
    for file in files:
        classification = class_map.get(file.id)
        if classification and classification.viewType != "Неопределённая":
            view_type = classification.viewType
            if view_type not in grouped:
                grouped[view_type] = []
            grouped[view_type].append(file.id)
    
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
    
    # Добавляем неопределённые файлы (без переименования)
    for classification in classifications:
        if classification.viewType == "Неопределённая" and classification.fileId not in result:
            file = next((f for f in files if f.id == classification.fileId), None)
            if file:
                result[classification.fileId] = {
                    "oldName": file.originalName,
                    "newName": file.originalName,
                    "viewType": "Неопределённая"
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
    
    # Тип вида (заменяем пробелы на разделитель)
    view_type_slug = view_type.replace(" ", separator)
    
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
                # Используем новое имя для файла в архиве
                zipf.write(file_path, mapping["newName"])
    
    return str(zip_path)