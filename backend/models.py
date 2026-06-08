from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


class SeparatorEnum(str, Enum):
    HYPHEN = "-"
    UNDERSCORE = "_"
    SPACE = " "


class ViewType(BaseModel):
    id: str
    name: str
    order: int
    isCustom: bool = False


class UploadedFile(BaseModel):
    id: str
    filename: str
    originalName: str
    size: int
    uploadedAt: datetime
    previewUrl: str
    viewType: str = ""
    order: int = 0


class ClassificationResult(BaseModel):
    fileId: str
    viewType: str
    confidence: float
    needsReview: bool
    reasoning: Optional[str] = None


class ProcessingSettings(BaseModel):
    viewTypes: List[ViewType]
    article: str = ""
    includeArticle: bool = True
    separator: SeparatorEnum = SeparatorEnum.UNDERSCORE


class Session(BaseModel):
    id: str
    files: List[UploadedFile] = []
    classifications: List[ClassificationResult] = []
    settings: ProcessingSettings
    createdAt: datetime
    expiresAt: datetime
    isClassifying: bool = False
    isProcessing: bool = False


class Template(BaseModel):
    id: str
    name: str
    viewTypes: List[ViewType]
    settings: ProcessingSettings = ProcessingSettings(viewTypes=[])
    createdAt: datetime


class ClassificationJob(BaseModel):
    job_id: str
    status: str  # "pending", "processing", "completed", "failed"
    results: List[ClassificationResult] = []
    error: Optional[str] = None


class ProcessingResponse(BaseModel):
    sessionId: str
    status: str
    zipPath: Optional[str] = None
    message: Optional[str] = None


class ErrorResponse(BaseModel):
    error: str
    detail: Optional[str] = None