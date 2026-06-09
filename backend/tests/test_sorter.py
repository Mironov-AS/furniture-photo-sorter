import pytest
from datetime import datetime
from models import Session, ProcessingSettings, ViewType, UploadedFile, SeparatorEnum
from services.sorter import sort_and_rename, _generate_filename


class TestGenerateFilename:
    def test_full_name(self):
        result = _generate_filename("SOFA", 1, "Прямой вид", "_", ".jpg")
        assert result == "SOFA_01_Прямой_вид.jpg"

    def test_no_article(self):
        result = _generate_filename("", 5, "Угловой вид", "_", ".jpg")
        assert result == "05_Угловой_вид.jpg"

    def test_no_view_type(self):
        result = _generate_filename("ART", 3, "", "_", ".jpg")
        assert result == "ART_03.jpg"

    def test_view_type_with_parentheses(self):
        result = _generate_filename("", 1, "Вид сбоку (слева)", "_", ".jpg")
        assert result == "01_Вид_сбоку_слева.jpg"

    def test_dash_separator(self):
        result = _generate_filename("SOFA", 1, "Прямой вид", "-", ".jpg")
        assert result == "SOFA-01-Прямой-вид.jpg"


class TestSortAndRename:
    def _create_session(self, include_view_type=True):
        return Session(
            id="test-session",
            settings=ProcessingSettings(
                viewTypes=[
                    ViewType(id="1", name="Прямой вид", order=1),
                    ViewType(id="2", name="Угловой вид", order=2),
                    ViewType(id="3", name="Вид сзади", order=3),
                ],
                article="TEST",
                includeArticle=True,
                includeViewType=include_view_type,
                separator=SeparatorEnum.UNDERSCORE,
            ),
            createdAt=datetime.now(),
            expiresAt=datetime.now(),
        )

    def _create_file(self, file_id, view_type=""):
        return UploadedFile(
            id=file_id,
            filename=f"{file_id}.jpg",
            originalName=f"photo_{file_id}.jpg",
            size=1000,
            uploadedAt=datetime.now(),
            previewUrl=f"/api/preview/{file_id}.jpg",
            viewType=view_type,
        )

    def test_sort_by_view_type_order(self):
        session = self._create_session()
        files = [
            self._create_file("f1", "Вид сзади"),
            self._create_file("f2", "Прямой вид"),
            self._create_file("f3", "Угловой вид"),
        ]

        result = sort_and_rename(session, files)

        # Порядок должен быть: Прямой(1), Угловой(2), Вид сзади(3)
        names = [result[f"f{i}"]["newName"] for i in [2, 3, 1]]
        assert names[0] == "TEST_01_Прямой_вид.jpg"
        assert names[1] == "TEST_02_Угловой_вид.jpg"
        assert names[2] == "TEST_03_Вид_сзади.jpg"

    def test_unique_numbers(self):
        session = self._create_session()
        files = [
            self._create_file("f1", "Прямой вид"),
            self._create_file("f2", "Прямой вид"),
            self._create_file("f3", "Угловой вид"),
        ]

        result = sort_and_rename(session, files)

        assert result["f1"]["newName"] == "TEST_01_Прямой_вид.jpg"
        assert result["f2"]["newName"] == "TEST_02_Прямой_вид.jpg"
        assert result["f3"]["newName"] == "TEST_03_Угловой_вид.jpg"

    def test_without_view_type(self):
        session = self._create_session(include_view_type=False)
        files = [
            self._create_file("f1", "Прямой вид"),
            self._create_file("f2", "Угловой вид"),
        ]

        result = sort_and_rename(session, files)

        assert result["f1"]["newName"] == "TEST_01.jpg"
        assert result["f2"]["newName"] == "TEST_02.jpg"

    def test_unclassified_files(self):
        session = self._create_session()
        files = [
            self._create_file("f1", "Прямой вид"),
            self._create_file("f2", ""),
        ]

        result = sort_and_rename(session, files)

        assert result["f1"]["newName"] == "TEST_01_Прямой_вид.jpg"
        assert result["f2"]["newName"] == "TEST_02.jpg"

    def test_files_without_type_at_end(self):
        session = self._create_session()
        files = [
            self._create_file("f1", "Вид сзади"),
            self._create_file("f2", ""),
            self._create_file("f3", "Прямой вид"),
        ]

        result = sort_and_rename(session, files)
        sorted_by_order = sorted(result.values(), key=lambda x: x["sortOrder"])
        names = [x["newName"] for x in sorted_by_order]

        assert names[0] == "TEST_01_Прямой_вид.jpg"
        assert names[1] == "TEST_02_Вид_сзади.jpg"
        assert names[2] == "TEST_03.jpg"
