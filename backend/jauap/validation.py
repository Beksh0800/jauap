"""Проверка входных данных. Сервер никогда не доверяет тому, что прислал браузер."""
import re

from flask import abort, request

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ValidationError(Exception):
    """Ошибки по полям: {"email": "Некорректный e-mail", ...} → ответ 422."""

    def __init__(self, fields: dict):
        super().__init__("validation error")
        self.fields = fields


def json_body() -> dict:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400)
    return data


def clean(data: dict, rules: dict) -> dict:
    """rules: {"поле": {"required": True, "max": 150, "choices": [...], "type": bool}}.
    Возвращает очищенные данные или выбрасывает ValidationError."""
    out, errors = {}, {}
    for field, rule in rules.items():
        value = data.get(field)
        if rule.get("type") is bool:
            out[field] = bool(value)
            continue
        value = "" if value is None else str(value).strip()
        if rule.get("required") and not value:
            errors[field] = "Обязательное поле"
        elif "min" in rule and value and len(value) < rule["min"]:
            errors[field] = f"Минимум {rule['min']} символов"
        elif "max" in rule and len(value) > rule["max"]:
            errors[field] = f"Максимум {rule['max']} символов"
        elif rule.get("choices") and value and value not in rule["choices"]:
            errors[field] = "Недопустимое значение"
        elif rule.get("email") and value and not EMAIL_RE.match(value):
            errors[field] = "Некорректный e-mail"
        out[field] = value
    if errors:
        raise ValidationError(errors)
    return out


def page_args(max_per_page: int = 50):
    """Номер страницы и размер страницы из ?page=&per_page= с безопасными границами."""
    page = request.args.get("page", 1, type=int) or 1
    per_page = request.args.get("per_page", 12, type=int) or 12
    return max(page, 1), min(max(per_page, 1), max_per_page)
