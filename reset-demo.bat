@echo off
rem Жауап: пересоздать демо-базу (все изменения в базе удалятся). Сервер должен быть остановлен.
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0backend"
..\.venv\Scripts\python -m flask --app run seed --reset
pause
