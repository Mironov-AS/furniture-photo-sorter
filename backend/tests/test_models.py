import pytest
from datetime import datetime
from models import (
    ViewType,
    UploadedFile,
    ProcessingSettings,
    Session,
    Template,
    SeparatorEnum,
)
from services.sorter import _generate_filename


class TestViewType:
    def test_create_view_type(self):
        vt = ViewType(id="1", name="Прямой вид", order=1)
        assert vt.id == "1"
        assert vt.name == "Прямой вид"
        assert vt.order == 1
        assert vt.isCustom is False

    def test_custom_view_type(self):
        vt = ViewType(id="10", name="Кастом", order=5, isCustom=True)
        assert vt.isCustom is True


class TestProcessingSettings:
    def test_default_settings(self):
        ps = ProcessingSettings(viewTypes=[])
        assert ps.article == ""
        assert ps.includeArticle is True
        assert ps.includeViewType is True
        assert ps.separator.value == "_"

    def test_custom_settings(self):
        ps = ProcessingSettings(
            viewTypes=[ViewType(id="1", name="Прямой", order=1)],
            article="SOFA-001",
            includeArticle=True,
            includeViewType=False,
            separator=SeparatorEnum.HYPHEN,
        )
        assert ps.article == "SOFA-001"
        assert ps.includeViewType is False
        assert ps.separator.value == "-"


class TestSession:
    def test_session_creation(self):
        ps = ProcessingSettings(viewTypes=[])
        session = Session(
            id="test-id",
            settings=ps,
            createdAt=datetime.now(),
            expiresAt=datetime.now(),
        )
        assert session.id == "test-id"
        assert session.files == []
        assert session.isClassifying is False
        assert session.isProcessing is False


class TestUploadedFile:
    def test_default_view_type(self):
        uf = UploadedFile(
            id="1",
            filename="test.jpg",
            originalName="test.jpg",
            size=1000,
            uploadedAt=datetime.now(),
            previewUrl="/api/preview/test.jpg",
        )
        assert uf.viewType == ""
        assert uf.order == 0


class TestFilenameGeneration:
    def test_with_article_and_view_type(self):
        result = _generate_filename("SOFA", 1, "Прямой вид", "_", ".jpg")
        assert result == "SOFA_01_Прямой_вид.jpg"

    def test_without_article(self):
        result = _generate_filename("", 5, "Угловой вид", "_", ".jpg")
        assert result == "05_Угловой_вид.jpg"

    def test_without_view_type(self):
        result = _generate_filename("ART", 3, "", "_", ".jpg")
        assert result == "ART_03.jpg"

    def test_with_dash_separator(self):
        result = _generate_filename("SOFA", 1, "Прямой вид", "-", ".jpg")
        assert result == "SOFA-01-Прямой-вид.jpg"

    def test_view_type_with_parentheses(self):
        result = _generate_filename("", 1, "Вид сбоку (слева)", "_", ".jpg")
        assert result == "01_Вид_сбоку_слева.jpg"
