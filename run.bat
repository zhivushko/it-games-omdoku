@echo off
setlocal
cd /d "%~dp0"

if not exist "backend\.venv\Scripts\python.exe" (
    echo [1/4] Creating Python virtual environment...
    python -m venv backend\.venv
)

echo [2/4] Installing backend dependencies...
backend\.venv\Scripts\python.exe -m pip install -q -r backend\requirements.txt

if not exist "frontend\node_modules" (
    echo [3/4] Installing frontend dependencies...
    pushd frontend
    call npm ci || call npm install
    popd
) else (
    echo [3/4] Frontend dependencies already installed.
)

echo [4/4] Building production frontend...
pushd frontend
call npm run build
popd

if "%JWT_SECRET%"=="" set JWT_SECRET=omskodoku-jwt-secret-2026

echo Starting Backend (http://localhost:8000)...
start "Omskodoku Backend" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000"

echo Starting Frontend Preview (http://localhost:5173)...
start "Omskodoku Frontend" cmd /k "cd /d "%~dp0frontend" && npm run preview -- --host 0.0.0.0 --port 5173"

echo.
echo Release build is running:
echo   Frontend SPA:    http://localhost:5173
echo   Backend Swagger: http://localhost:8000/docs
endlocal
