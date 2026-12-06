"""Единый формат ошибок API: {"error": "текст"} и правильный HTTP-код."""
from flask import jsonify
from werkzeug.exceptions import HTTPException

from .extensions import db
from .i18n import MESSAGES, t
from .validation import ValidationError


def register_error_handlers(app):
    @app.errorhandler(ValidationError)
    def validation_error(e):
        return jsonify(error=t("check_fields"), fields=e.fields), 422

    @app.errorhandler(HTTPException)
    def http_error(e):
        # Свой текст из abort(409, "…") показываем, стандартный английский — заменяем
        custom = e.description != type(e).description
        message = e.description if custom else (
            t(f"http_{e.code}") if f"http_{e.code}" in MESSAGES else e.name)
        return jsonify(error=message), e.code

    @app.errorhandler(Exception)
    def server_error(e):
        db.session.rollback()
        app.logger.exception("Необработанная ошибка")  # подробности — только в лог сервера
        return jsonify(error=t("http_500")), 500
