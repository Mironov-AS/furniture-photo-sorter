# Furniture Photo Sorter — Спецификация

## Концепция

Сервис для сортировки и систематизации фотографий мягкой мебели. Пользователь вручную классифицирует фото по типам ракурсов и формирует архив с правильным именованием файлов.

**Не использует AI-классификацию** — пользователь сам определяет тип каждого фото.

## Flow (Упрощённый)

### Шаг 1: Загрузка
- Drag & drop или выбор файлов
- JPG, PNG, WEBP до 10MB
- Показ превью загруженных фото

### Шаг 2: Сортировка
- Ручная сортировка файлов перетаскиванием
- Порядковый номер для каждого фото

### Шаг 3: Выбор типа вида
- Для каждого фото: выпадающий список с типами
- Типы: Прямой вид, Угловой вид, Вид сверху, Вид сбоку (слева), Вид сбоку (справа), Вид сзади, Вид снизу

### Шаг 4: Шаблоны
- Сохранить текущие настройки как шаблон
- Загрузить существующий шаблон
- Изменить шаблон
- Удалить шаблон

### Шаг 5: Наименование
- Правило: `[Артикул]_[Номер]_[ТипВида].ext`
- Настраиваемый разделитель (_ или -)
- Возможность включить/исключить артикул

### Шаг 6: Экспорт
- Скачивание ZIP архива
- Файлы сортированы по типу
- Именование по правилу

## Типы видов

| ID | Название |
|----|----------|
| 1 | Прямой вид |
| 2 | Угловой вид |
| 3 | Вид сверху |
| 4 | Вид сбоку (слева) |
| 5 | Вид сбоку (справа) |
| 6 | Вид сзади |
| 7 | Вид снизу |

## Модели данных

### Session
```json
{
  "id": "uuid",
  "files": [{"id": "uuid", "filename": "orig.jpg", "viewType": "Прямой вид", "order": 1}],
  "settings": {
    "article": "SKU-001",
    "includeArticle": true,
    "separator": "_"
  },
  "createdAt": "datetime",
  "expiresAt": "datetime"
}
```

### Template
```json
{
  "id": "uuid",
  "name": "Мой шаблон",
  "viewTypes": [{"id": "1", "name": "Прямой вид", "order": 1}],
  "settings": {
    "article": "",
    "includeArticle": true,
    "separator": "_"
  },
  "createdAt": "datetime"
}
```

## API Endpoints

### Session
- `POST /api/session` — создать сессию
- `GET /api/session/{id}` — получить сессию
- `PUT /api/settings/{id}` — обновить настройки

### Files
- `POST /api/upload/{session_id}` — загрузить файлы
- `DELETE /api/upload/{session_id}/{file_id}` — удалить файл
- `GET /api/files/{session_id}` — список файлов
- `PUT /api/files/{session_id}/{file_id}` — обновить файл (viewType, order)

### Templates
- `GET /api/templates` — список шаблонов
- `POST /api/templates` — создать шаблон
- `PUT /api/templates/{id}` — обновить шаблон
- `DELETE /api/templates/{id}` — удалить шаблон

### Export
- `POST /api/process/{session_id}` — создать архив
- `GET /api/download/{session_id}` — скачать архив

## Frontend UI

### Wizard Steps
1. **Upload** — загрузка файлов с превью
2. **Sort** — drag & drop сортировка
3. **Classify** — выбор типа для каждого фото
4. **Templates** — управление шаблонами
5. **Export** — формирование и скачивание архива

### Компоненты
- `Step1Upload` — загрузка и превью
- `Step2Sort` — drag & drop сортировка
- `Step3Classify` — ручная классификация
- `Step4Templates` — CRUD шаблонов
- `Step5Export` — экспорт в ZIP

## Технический стек

- **Frontend**: React + Vite + TypeScript
- **Backend**: FastAPI + Python
- **Storage**: File system + JSON sessions