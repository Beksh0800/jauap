"""Регистрация, вход, выход. Сессия хранится в подписанной HttpOnly-cookie."""
from flask import Blueprint, abort, jsonify

from ..extensions import db, limiter
from ..models import User
from ..security import current_user, login_required, login_user, logout_user
from ..validation import clean, json_body

bp = Blueprint("auth", __name__, url_prefix="/auth")

REGISTER_RULES = {
    "email": {"required": True, "max": 120, "email": True},
    "password": {"required": True, "min": 8, "max": 128},
    "name": {"required": True, "max": 80},
    # Модератора нельзя зарегистрировать самому — его создаёт администратор (команда seed)
    "role": {"required": True, "choices": ["seeker", "employer"]},
    "company": {"max": 120},
}


@bp.post("/register")
@limiter.limit("5 per minute")
def register():
    data = clean(json_body(), REGISTER_RULES)
    data["email"] = data["email"].lower()
    if User.query.filter_by(email=data["email"]).first():
        abort(409, "Пользователь с таким e-mail уже есть")
    user = User(email=data["email"], name=data["name"], role=data["role"],
                company=data["company"] if data["role"] == "employer" else "")
    user.set_password(data["password"])
    db.session.add(user)
    db.session.commit()
    login_user(user)
    return jsonify(user.to_dict()), 201


@bp.post("/login")
@limiter.limit("10 per minute")  # защита от подбора пароля
def login():
    data = json_body()
    email = str(data.get("email", "")).strip().lower()
    user = User.query.filter_by(email=email).first()
    # Одинаковое сообщение для «нет такого e-mail» и «неверный пароль»: не подсказываем, что есть в базе
    if user is None or not user.check_password(str(data.get("password", ""))):
        abort(401, "Неверный e-mail или пароль")
    login_user(user)
    return jsonify(user.to_dict())


@bp.post("/logout")
def logout():
    logout_user()
    return "", 204


@bp.get("/me")
@login_required()
def me():
    return jsonify(current_user().to_dict())
