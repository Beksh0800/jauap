@echo off
rem Жауап: запуск. Сайт откроется в браузере: http://127.0.0.1:5000
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0backend"

if not exist ..\.venv\Scripts\python.exe (
    echo Сначала запустите setup.bat
    pause
    exit /b 1
)
if not exist ..\frontend\dist\index.html (
    echo Нет собранного сайта frontend\dist. Будет работать только API. См. ПЕРЕНОС.md
)

echo Сайт: http://127.0.0.1:5000   (остановить: закрыть это окно или Ctrl+C)
start "" cmd /c "timeout /t 5 >nul & start http://127.0.0.1:5000"
..\.venv\Scripts\python run.py
pause
