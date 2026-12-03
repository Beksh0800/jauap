"""Раздача собранного React-клиента (frontend/dist) тем же сервером Flask.

В разработке клиент запускает Vite (npm run dev). Для демонстрации и переноса на другой
компьютер клиент собирается заранее (npm run build), и тогда весь сайт работает от одного
процесса Python на одном адресе — Node.js на целевом компьютере не нужен.
"""
from flask import abort, send_from_directory

from .config import ROOT_DIR

DIST = ROOT_DIR / "frontend" / "dist"


def register_spa(app):
    if not (DIST / "index.html").exists():
        return  # клиент не собран — работает только API

    @app.get("/", defaults={"path": ""})
    @app.get("/<path:path>")
    def spa(path):
        if path.startswith("api/"):
            abort(404)  # неизвестный адрес API — JSON-ошибка, а не страница
        if path and (DIST / path).is_file():
            return send_from_directory(DIST, path)  # JS, CSS, картинки
        # Любой другой адрес (/vacancy/5, /employer) отдаёт React-приложение,
        # а нужную страницу выбирает React Router в браузере
        return send_from_directory(DIST, "index.html")
