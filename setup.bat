@echo off
rem Жауап: установка на новом компьютере. Запускать один раз (нужен интернет).
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"

rem Предпочитаем Python 3.12 (на нём проверено), иначе любой установленный
set PY=python
where py >nul 2>nul && set PY=py -3
py -3.12 --version >nul 2>nul && set PY=py -3.12

echo [1/3] Создаю виртуальное окружение .venv ...
if not exist .venv\Scripts\python.exe (
    %PY% -m venv .venv || goto nopython
)

echo [2/3] Устанавливаю библиотеки (1-3 минуты) ...
.venv\Scripts\python -m pip install --disable-pip-version-check -q -r backend\requirements.txt || goto error

echo [3/3] Заполняю демо-базу ...
cd backend
..\.venv\Scripts\python -m flask --app run seed || goto error
cd ..

echo.
echo Готово. Теперь запустите start.bat
pause
exit /b 0

:nopython
echo.
echo Python не найден. Установите Python 3.12 с python.org
echo (при установке отметьте "Add python.exe to PATH") и запустите setup.bat ещё раз.
pause
exit /b 1

:error
echo.
echo Ошибка установки. Сообщение выше подскажет причину (см. ПЕРЕНОС.md, раздел "Если не работает").
pause
exit /b 1
