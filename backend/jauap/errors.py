"""Единый формат ошибок API: {"error": "текст"} и правильный HTTP-код."""
from flask import jsonify
from werkzeug.exceptions import HTTPException

from .extensions import db
from .validation import ValidationError

MESSAGES = {
    400: "Некорректный запрос",
    401: "Нужно войти в аккаунт",
    403: "Недостаточно прав",
    404: "Не найдено",
    405: "Метод не поддерживается",
    409: "Конфликт данных",
    413: "Слишком большой запрос",
    415: "Ожидается JSON (Content-Type: application/json)",
    429: "Слишком много запросов, попробуйте позже",
}


def register_error_handlers(app):
    @app.errorhandler(ValidationError)
    def validation_error(e):
        return jsonify(error="Проверьте заполнение полей", fields=e.fields), 422

    @app.errorhandler(HTTPException)
    def http_error(e):
        # Свой текст из abort(409, "…") показываем, стандартный английский — заменяем
        custom = e.description != type(e).description
        message = e.description if custom else MESSAGES.get(e.code, e.name)
        return jsonify(error=message), e.code

    @app.errorhandler(Exception)
    def server_error(e):
        db.session.rollback()
        app.logger.exception("Необработанная ошибка")  # подробности — только в лог сервера
        return jsonify(error="Внутренняя ошибка сервера"), 500
