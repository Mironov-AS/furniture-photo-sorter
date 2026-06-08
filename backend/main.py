from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from config import get_settings
from routers import upload, classify, process, session

# Инициализация приложения
app = FastAPI(
    title="Furniture Photo Sorter",
    description="Сервис сортировки и именования фотографий мягкой мебели",
    version="1.0.0"
)

# Настройка CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Подключение роутеров
app.include_router(upload.router)
app.include_router(classify.router)
app.include_router(process.router)
app.include_router(session.router)

# Health check
@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "furniture-sorter"}

@app.get("/")
async def root():
    return {
        "message": "Furniture Photo Sorter API",
        "version": "1.0.0",
        "docs": "/docs"
    }

if __name__ == "__main__":
    import uvicorn
    settings = get_settings()
    uvicorn.run(app, host="0.0.0.0", port=settings.port)