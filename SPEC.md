# Сервис сортировки и именования фотографий мягкой мебели

## 1. Концепция и видение

Профессиональный веб-инструмент для каталогизации фотографий мягкой мебели с ИИ-классификацией ракурсов. Интерфейс в стиле современного фото-редактора — минималистичный, но функциональный, с акцентом на визуальный предпросмотр и drag-and-drop взаимодействие. Ощущение: инструмент профессионала, который экономит время и устраняет рутину.

##2. Дизайн-система

### Цветовая палитра
- **Primary**: `#2563EB` (синий — доверие, профессионализм)
- **Primary Dark**: `#1D4ED8`
- **Secondary**: `#64748B` (серо-синий)
- **Accent**: `#10B981` (зелёный — успех, подтверждение)
- **Warning**: `#F59E0B` (жёлтый — требует внимания)
- **Error**: `#EF4444` (красный)
- **Background**: `#F8FAFC` (светло-серый)
- **Surface**: `#FFFFFF`
- **Border**: `#E2E8F0`
- **Text Primary**: `#1E293B`
- **Text Secondary**: `#64748B`

### Типографика
- **Заголовки**: Inter, 600-700 weight
- **Основной текст**: Inter, 400-500 weight
- **Моноширинный** (для имён файлов): JetBrains Mono

### Компоненты UI
- Карточки с закруглёнными углами (12px)
- Кнопки: primary (синие), secondary (серые), ghost (прозрачные)
- Прогресс-бары с анимацией
- Badges для статусов (уверенность ИИ)
- Drag-and-drop зоны с пунктирной границей

## 3. Структура и навигация

### Пошаговый мастер (5 шагов)
1. **Загрузка** — drop-zone + список файлов
2. **Порядок видов** — настройка последовательности типов
3. **Именование** — артикул и формат
4. **Проверка** — предпросмотр с корректировкой
5. **Результат** — обработка и скачивание

### Визуальный прогресс-индикатор
Горизонтальный progress bar вверху показывает текущий шаг (1-5).

## 4. Функциональность

### 4.1 Загрузка фотографий
- Drag-and-drop зона + кнопка выбора файлов
- Поддержка: JPG, PNG, WEBP (до 10 МБ)
- Прогресс-бар загрузки
- Список загруженных файлов с превью и кнопкой удаления
- Валидация формата и размера

### 4.2 Настройка порядка видов
- Предустановленные типы:
  - Прямой вид
  - Угловой вид
  - Вид сверху
  - Вид сбоку (слева)
  - Вид сбоку (справа)
  - Вид сзади
  - Вид снизу
- Возможность добавления пользовательских типов
- Drag-and-drop для изменения порядка
- Числовые номера позиций (1, 2, 3...)
- Сохранение/загрузка шаблонов

### 4.3 Настройка именования
- Поле ввода артикула
- Чекбокс "Добавлять артикул в начало"
- Выбор разделителя: дефис, underscore, пробел
- Превью итогового имени файла

### 4.4 ИИ-классификация
- Используется Yandex ART API
- Анализ каждого изображения
- Классификация по7 типам видов
- Confidence score (0-100%)
- Фото с confidence < 70% помечаются как "требуют проверки"

### 4.5 Ручная корректировка
- Grid-превью всех фото с метками
- Цветовые индикаторы confidence:
  - ≥70%: зелёный badge
  - <70%: жёлтый badge
- Выпадающий список для изменения метки
- Групповое выделение и редактирование
- Drag-and-drop для изменения порядка
- Кнопка "Пропустить" (неопределённая)

### 4.6 Обработка и выгрузка
- Финальная сортировка по порядку видов
- Переименование по шаблону
- Формирование ZIP-архива
- Кнопка "Скачать результат"
- Кнопка "Новая сессия"

## 5. Техническая архитектура

### Backend (FastAPI + Python)
```
backend/
├── main.py              # FastAPI app entry
├── config.py            # Configuration
├── models.py            # Pydantic models
├── routers/
│   ├── upload.py        # File upload endpoints
│   ├── classify.py     # AI classification
│   ├── process.py      # Processing& ZIP generation
│   └── session.py      # Session management
├── services/
│   ├── yandex_art.py    # Yandex ART API client
│   ├── classifier.py    # Image classification logic
│   ├── sorter.py       # Sorting logic
│   └── renamer.py      # File renaming logic
├── utils/
│   └── storage.py      # Temporary file storage
└── requirements.txt
```

### Frontend (React + Vite)
```
frontend/
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   ├── components/
│   │   ├── Wizard/
│   │   │   ├── Wizard.tsx
│   │   │   ├── StepIndicator.tsx
│   │   │   ├── Step1Upload.tsx
│   │   │   ├── Step2Order.tsx
│   │   │   ├── Step3Naming.tsx
│   │   │   ├── Step4Review.tsx
│   │   │   └── Step5Result.tsx
│   │   ├── FileList/
│   │   │   ├── FileItem.tsx
│   │   │   └── FileGrid.tsx
│   │   ├── ViewTypes/
│   │   │   ├── ViewTypeItem.tsx
│   │   │   └── ViewTypeList.tsx
│   │   ├── PhotoCard/
│   │   │   └── PhotoCard.tsx
│   │   └── ui/
│   │       ├── Button.tsx
│   │       ├── Input.tsx
│   │       ├── Select.tsx
│   │       ├── Checkbox.tsx
│   │       ├── Badge.tsx
│   │       └── ProgressBar.tsx
│   ├── hooks/
│   │   ├── useWizard.ts
│   │   └── useApi.ts
│   ├── types/
│   │   └── index.ts
│   └── api/
│       └── client.ts
├── index.html
├── package.json
├── vite.config.ts
└── tsconfig.json
```

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/upload` | Upload images |
| DELETE | `/api/upload/{filename}` | Remove uploaded file |
| GET | `/api/files` | List uploaded files |
| POST | `/api/classify` | Run AI classification |
| GET | `/api/classify/status/{job_id}` | Check classification status |
| POST | `/api/process` | Process and generate ZIP |
| GET | `/api/download/{session_id}` | Download ZIP |
| POST | `/api/session` | Create new session |
| GET | `/api/session/{session_id}` | Get session state |
| PUT | `/api/settings` | Save sort/naming settings |
| GET | `/api/templates` | List saved templates |
| POST | `/api/templates` | Save new template |
| DELETE | `/api/templates/{id}` | Delete template |

### Модели данных

```typescript
interface UploadedFile {
  id: string;
  filename: string;
  originalName: string;
  size: number;
  uploadedAt: string;
  previewUrl: string;
}

interface ViewType {
  id: string;
  name: string;
  order: number;
  isCustom: boolean;
}

interface ClassificationResult {
  fileId: string;
  viewType: string;
  confidence: number;
  needsReview: boolean;
}

interface ProcessingSettings {
  viewTypes: ViewType[];
  article: string;
  includeArticle: boolean;
  separator: '-' | '_' | ' ';
}

interface Session {
  id: string;
  files: UploadedFile[];
  classifications: ClassificationResult[];
  settings: ProcessingSettings;
  createdAt: string;
  expiresAt: string;
}
```

## 6. Конфигурация

### Environment Variables
```
YANDEX_ART_API_KEY=AQVN39kofBEHI_ol0gxNO2tgwwG1N5LPipMF5SMl
YANDEX_ART_MODEL=art://b1g0i9ec4ojktqk4t58k/aliceai-image-art-3.0/latest
MAX_FILE_SIZE_MB=10
SESSION_TTL_HOURS=1
UPLOAD_DIR=/tmp/furniture-sorter/uploads
```

## 7. ИИ-классификация (Yandex ART)

### Промпт для классификации
```
Проанализируй фотографию мягкой мебели (диван, кресло, пуф) и определи ракурс съёмки.
Классифицируй по одному из типов:
- Прямой вид — фронтальная съёмка, диван виден спереди
- Угловой вид — съёмка под углом, видна боковая часть
- Вид сверху — верхняя часть мебели
- Вид сбоку (слева) — боковая сторона слева
- Вид сбоку (справа) — боковая сторона справа
- Вид сзади — задняя часть
- Вид снизу — нижняя часть (редко)

Ответ верни в формате JSON:
{
  "viewType": "Тип вида",
  "confidence": 0-100,
  "reasoning": "Краткое обоснование"
}
```

### Обработка результатов
- Confidence ≥ 70%: автоматическое назначение
- Confidence < 70%: пометка "требует проверки"
- Confidence < 40%: пометка "неопределённая"

## 8. Формирование имени файла

### Шаблон
```
{[Артикул]}_[Номер]_[ТипВида].[Расширение]
```

### Примеры
- `DVN-123_01_ПрямойВид.jpg`
- `Sofa_02_УгловойВид.png`
- `Кресло-01_03_ВидСбокуСлева.webp`

### Правила
- Номер: двузначный (01, 02, ...)
- Тип вида: соответствует справочнику
- Пробелы в типе вида заменяются на разделитель
- Если артикул пустой и чекбокс не отмечен: `_01_ПрямойВид.jpg`
