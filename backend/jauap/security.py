"""Авторизация (кто вошёл и что ему можно) и защитные HTTP-заголовки."""
from functools import wraps

from flask import abort, g, request, session

from .extensions import db
from .models import User


def current_user() -> User | None:
    """Пользователь текущей сессии. В cookie хранится только id, подписанный SECRET_KEY."""
    if "user" not in g:
        uid = session.get("user_id")
        g.user = db.session.get(User, uid) if uid is not None else None
    return g.user


def login_user(user: User):
    session.clear()  # новая сессия при входе — защита от фиксации сессии
    session["user_id"] = user.id
    session.permanent = True
    g.user = user


def logout_user():
    session.clear()
    g.user = None


def login_required(*roles):
    """Декоратор: @login_required() — любой вошедший, @login_required("employer") — только роль."""
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            user = current_user()
            if user is None:
                abort(401)
            if roles and user.role not in roles:
                abort(403)
            return view(*args, **kwargs)
        return wrapper
    return decorator


def require_json_for_writes():
    """Защита от CSRF: изменяющие запросы принимаются только с Content-Type: application/json.
    Чужой сайт не может отправить такой запрос без CORS-разрешения, а CORS мы не включаем.
    Вместе с SameSite=Lax у cookie это закрывает подделку запросов с других сайтов.
    DELETE не проверяем: такой метод браузер и так не отправит на чужой сайт без CORS."""
    if request.method in ("POST", "PUT", "PATCH") and not request.is_json:
        abort(415)


def set_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"      # браузер не угадывает тип файла
    response.headers["X-Frame-Options"] = "DENY"                # нельзя встроить в чужой iframe
    response.headers["Referrer-Policy"] = "same-origin"
    if response.mimetype == "application/json":
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        response.headers["Cache-Control"] = "no-store"          # личные данные не кешируются
    return response
