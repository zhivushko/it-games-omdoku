from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth.router import router as auth_router
from app.events.router import router as events_router
from app.rating.router import router as rating_router
from app.sudoku.router import router as sudoku_router


def run_startup_seeders() -> None:
    """Вызов сидеров БД при старте приложения."""
    from app.parsers.seeder import seed_all

    seed_all()


@asynccontextmanager
async def lifespan(_: FastAPI):
    run_startup_seeders()
    yield


app = FastAPI(
    title="Омскодоку: Пасьянс — API",
    version="0.1.0",
    description="MVP API для команды № 13 (Модуль Д, Чемпионат iTИгры ТОП-ИТ).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(events_router)
app.include_router(rating_router)
app.include_router(sudoku_router)


@app.get("/api/health", tags=["system"])
async def health_check():
    return {"status": "ok", "service": "omskodoku-backend"}
