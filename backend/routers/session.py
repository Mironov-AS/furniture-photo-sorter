from fastapi import APIRouter, HTTPException
from utils.storage import storage
from models import Session, ProcessingSettings, ViewType, Template, ViewTypeReference, STANDARD_VIEW_TYPES
from typing import List
import json
import uuid
from datetime import datetime
from pathlib import Path

router = APIRouter(prefix="/api", tags=["session"])

# Файл для хранения шаблонов
TEMPLATES_FILE = Path("/tmp/furniture-sorter/templates.json")


def _load_templates() -> List[Template]:
    """Загружает шаблоны из файла"""
    if not TEMPLATES_FILE.exists():
        return []
    
    with open(TEMPLATES_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)
        return [Template(**t) for t in data]


def _save_templates(templates: List[Template]) -> None:
    """Сохраняет шаблоны в файл"""
    TEMPLATES_FILE.parent.mkdir(parents=True, exist_ok=True)
    
    with open(TEMPLATES_FILE, "w", encoding="utf-8") as f:
        json.dump([t.model_dump(mode="json") for t in templates], f, ensure_ascii=False, indent=2)


@router.get("/view-types")
async def list_view_types() -> List[ViewTypeReference]:
    """Получение справочника типов видов"""
    return STANDARD_VIEW_TYPES


@router.post("/session")
async def create_session(settings: ProcessingSettings):
    """Создание новой сессии"""
    session = storage.create_session(settings)
    return session


@router.get("/session/{session_id}")
async def get_session(session_id: str):
    """Получение состояния сессии"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    return session


@router.put("/settings/{session_id}")
async def update_settings(session_id: str, settings: ProcessingSettings):
    """Обновление настроек сессии"""
    session = storage.get_session(session_id)
    
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    
    session.settings = settings
    storage.update_session(session)
    
    return {"success": True}


@router.get("/templates")
async def list_templates() -> List[Template]:
    """Получение списка шаблонов"""
    return _load_templates()


@router.post("/templates")
async def create_template(template: Template):
    """Сохранение нового шаблона"""
    templates = _load_templates()
    
    # Генерируем ID если его нет
    if not template.id:
        template.id = str(uuid.uuid4())
    
    template.createdAt = datetime.now()
    
    templates.append(template)
    _save_templates(templates)
    
    return template


@router.delete("/templates/{template_id}")
async def delete_template(template_id: str):
    """Удаление шаблона"""
    templates = _load_templates()
    templates = [t for t in templates if t.id != template_id]
    _save_templates(templates)
    
    return {"success": True}


@router.put("/templates/{template_id}")
async def update_template(template_id: str, template: Template):
    """Обновление шаблона"""
    templates = _load_templates()
    
    for i, t in enumerate(templates):
        if t.id == template_id:
            templates[i] = template
            _save_templates(templates)
            return template
    
    raise HTTPException(status_code=404, detail="Шаблон не найден")


@router.post("/cleanup")
async def cleanup_expired():
    """Очистка просроченных сессий"""
    cleaned = storage.cleanup_expired_sessions()
    return {"cleaned": cleaned}