from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth.router import router as auth_router
from app.games.router import router as games_router
from app.sudoku.router import router as sudoku_router


def run_startup_seeders() -> None:
    """Инициализация БД и сидеров всех игровых режимов «ОмДоку» при старте."""
    from app.parsers.seeder import seed_all

    seed_all()


@asynccontextmanager
async def lifespan(_: FastAPI):
    run_startup_seeders()
    yield


app = FastAPI(
    title="ОмДоку — API",
    version="1.0.0",
    description="Игровая платформа ИТ-профориентации Омской области «ОмДоку»: Сетка 3×3, Wordle, Ситуации и Тест.",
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
app.include_router(sudoku_router)
app.include_router(games_router)


@app.get("/api/health", tags=["system"])
async def health_check():
    return {"status": "ok", "service": "omdoku-backend"}
