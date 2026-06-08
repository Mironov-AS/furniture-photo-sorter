import os
import json
import uuid
import shutil
from pathlib import Path
from typing import Dict, Optional
from datetime import datetime, timedelta
from models import Session, ProcessingSettings, ViewType, UploadedFile, ClassificationResult


class StorageService:
    """Сервис для управления файлами и сессиями"""

    def __init__(self, base_dir: str = "/tmp/furniture-sorter"):
        self.base_dir = Path(base_dir)
        self.sessions_dir = self.base_dir / "sessions"
        self.uploads_dir = self.base_dir / "uploads"
        self.results_dir = self.base_dir / "results"
        
        # Создаём директории
        for d in [self.sessions_dir, self.uploads_dir, self.results_dir]:
            d.mkdir(parents=True, exist_ok=True)

    def create_session(self, settings: ProcessingSettings) -> Session:
        """Создаёт новую сессию"""
        session_id = str(uuid.uuid4())
        now = datetime.now()
        
        session = Session(
            id=session_id,
            settings=settings,
            createdAt=now,
            expiresAt=now + timedelta(hours=1)
        )
        
        self._save_session(session)
        
        # Создаём директорию для загрузок сессии
        session_upload_dir = self.uploads_dir / session_id
        session_upload_dir.mkdir(exist_ok=True)
        
        return session

    def get_session(self, session_id: str) -> Optional[Session]:
        """Получает сессию по ID"""
        session_path = self.sessions_dir / f"{session_id}.json"
        
        if not session_path.exists():
            return None
        
        with open(session_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            return Session(**data)

    def update_session(self, session: Session) -> Session:
        """Обновляет сессию"""
        session.expiresAt = datetime.now() + timedelta(hours=1)
        self._save_session(session)
        return session

    def _save_session(self, session: Session) -> None:
        """Сохраняет сессию на диск"""
        session_path = self.sessions_dir / f"{session.id}.json"
        
        with open(session_path, "w", encoding="utf-8") as f:
            json.dump(session.model_dump(mode="json"), f, ensure_ascii=False, indent=2)

    def save_file(self, session_id: str, file_content: bytes, original_name: str) -> UploadedFile:
        """Сохраняет загруженный файл"""
        file_id = str(uuid.uuid4())
        extension = Path(original_name).suffix.lower()
        
        # Генерируем уникальное имя файла
        new_filename = f"{file_id}{extension}"
        file_path = self.uploads_dir / session_id / new_filename
        
        # Сохраняем файл
        with open(file_path, "wb") as f:
            f.write(file_content)
        
        # Создаём запись о файле
        uploaded_file = UploadedFile(
            id=file_id,
            filename=new_filename,
            originalName=original_name,
            size=len(file_content),
            uploadedAt=datetime.now(),
            previewUrl=f"/api/files/{session_id}/{new_filename}"
        )
        
        return uploaded_file

    def delete_file(self, session_id: str, file_id: str) -> bool:
        """Удаляет файл из сессии"""
        session = self.get_session(session_id)
        if not session:
            return False
        
        # Находим файл в списке
        file_to_delete = next((f for f in session.files if f.id == file_id), None)
        if not file_to_delete:
            return False
        
        # Удаляем физический файл
        file_path = self.uploads_dir / session_id / file_to_delete.filename
        if file_path.exists():
            file_path.unlink()
        
        # Удаляем из списка файлов сессии
        session.files = [f for f in session.files if f.id != file_id]
        session.classifications = [c for c in session.classifications if c.fileId != file_id]
        
        self.update_session(session)
        return True

    def get_file_path(self, session_id: str, filename: str) -> Optional[Path]:
        """Получает путь к файлу"""
        file_path = self.uploads_dir / session_id / filename
        return file_path if file_path.exists() else None

    def save_classifications(self, session_id: str, classifications: list[ClassificationResult]) -> None:
        """Сохраняет результаты классификации"""
        session = self.get_session(session_id)
        if session:
            session.classifications = classifications
            session.isClassifying = False
            self.update_session(session)

    def cleanup_expired_sessions(self) -> int:
        """Удаляет просроченные сессии"""
        now = datetime.now()
        cleaned = 0
        
        for session_file in self.sessions_dir.glob("*.json"):
            with open(session_file, "r", encoding="utf-8") as f:
                data = json.load(f)
                expires = datetime.fromisoformat(data["expiresAt"])
                
                if expires < now:
                    session_id = data["id"]
                    
                    # Удаляем файлы сессии
                    session_upload_dir = self.uploads_dir / session_id
                    if session_upload_dir.exists():
                        shutil.rmtree(session_upload_dir)
                    
                    # Удаляем файл сессии
                    session_file.unlink()
                    cleaned += 1
        
        return cleaned

    def get_result_zip_path(self, session_id: str) -> Optional[Path]:
        """Получает путь к готовому ZIP"""
        zip_path = self.results_dir / f"{session_id}.zip"
        return zip_path if zip_path.exists() else None


# Глобальный экземпляр хранилища
storage = StorageService()