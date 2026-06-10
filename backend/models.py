from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


class SeparatorEnum(str, Enum):
    HYPHEN = "-"
    UNDERSCORE = "_"
    SPACE = " "


class Color(BaseModel):
    id: str
    name: str


class ColorInfo(BaseModel):
    name: str
    rgb: List[int] = []
    confidence: float = 0.0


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
    colorId: str = ""
    suggestedColor: Optional[ColorInfo] = None


class ClassificationResult(BaseModel):
    fileId: str
    viewType: str
    confidence: float
    needsReview: bool
    reasoning: Optional[str] = None


class ProcessingSettings(BaseModel):
    viewTypes: List[ViewType] = []
    colors: List[Color] = []
    article: str = ""
    includeArticle: bool = True
    includeViewType: bool = True
    separator: SeparatorEnum = SeparatorEnum.UNDERSCORE
    groupByColor: bool = True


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
    id: Optional[str] = None
    name: str
    viewTypes: List[ViewType] = []
    settings: Optional[ProcessingSettings] = None
    createdAt: Optional[datetime] = None


class ViewTypeReference(BaseModel):
    """Справочник типов видов"""
    id: str
    name: str
    description: Optional[str] = None


# Стандартные типы видов
STANDARD_VIEW_TYPES = [
    ViewTypeReference(id="1", name="Прямой вид", description="Вид спереди, симметричный ракурс"),
    ViewTypeReference(id="2", name="Угловой вид", description="Вид под углом, асимметричный ракурс"),
    ViewTypeReference(id="3", name="Вид сверху", description="Вид сверху на поверхность"),
    ViewTypeReference(id="4", name="Вид сбоку (слева)", description="Вид с левой стороны"),
    ViewTypeReference(id="5", name="Вид сбоку (справа)", description="Вид с правой стороны"),
    ViewTypeReference(id="6", name="Вид сзади", description="Вид с задней стороны"),
    ViewTypeReference(id="7", name="Вид снизу", description="Вид снизу, днище"),
]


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