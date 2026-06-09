import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


class TestHealth:
    def test_health_endpoint(self):
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert data["service"] == "furniture-sorter"


class TestViewTypes:
    def test_list_view_types(self):
        response = client.get("/api/view-types")
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 7
        assert data[0]["name"] == "Прямой вид"


class TestTemplates:
    def test_create_and_list_template(self):
        # Создаём шаблон
        response = client.post("/api/templates", json={
            "name": "Тестовый шаблон",
            "viewTypes": [
                {"id": "1", "name": "Прямой вид", "order": 1},
                {"id": "2", "name": "Угловой вид", "order": 2},
            ],
            "settings": {
                "article": "TEST",
                "includeArticle": True,
                "includeViewType": True,
                "separator": "_",
            },
        })
        assert response.status_code == 200
        template_id = response.json()["id"]

        # Проверяем список
        response = client.get("/api/templates")
        assert response.status_code == 200
        templates = response.json()
        assert len(templates) >= 1

        # Удаляем
        response = client.delete(f"/api/templates/{template_id}")
        assert response.status_code == 200


class TestSession:
    def test_create_session(self):
        response = client.post("/api/session", json={
            "viewTypes": [{"id": "1", "name": "Прямой вид", "order": 1}],
            "article": "",
            "includeArticle": True,
            "includeViewType": True,
            "separator": "_",
        })
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert len(data["files"]) == 0

    def test_get_session_not_found(self):
        response = client.get("/api/session/nonexistent")
        assert response.status_code == 404


class TestSettings:
    def test_update_settings(self):
        # Создаём сессию
        response = client.post("/api/session", json={
            "viewTypes": [{"id": "1", "name": "Прямой вид", "order": 1}],
            "article": "",
            "includeArticle": True,
            "includeViewType": True,
            "separator": "_",
        })
        session_id = response.json()["id"]

        # Обновляем настройки
        response = client.put(f"/api/settings/{session_id}", json={
            "viewTypes": [{"id": "1", "name": "Прямой вид", "order": 1}],
            "article": "SOFA-001",
            "includeArticle": True,
            "includeViewType": False,
            "separator": "-",
        })
        assert response.status_code == 200

        # Проверяем
        response = client.get(f"/api/session/{session_id}")
        data = response.json()
        assert data["settings"]["article"] == "SOFA-001"
        assert data["settings"]["includeViewType"] is False
        assert data["settings"]["separator"] == "-"
