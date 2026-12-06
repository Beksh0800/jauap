"""Общие функции для модулей API."""
from flask import abort, current_app

from ..extensions import db
from ..ml.predictor import render_reasons
from ..models import Vacancy
from ..security import current_user


def predictor():
    return current_app.extensions["predictor"]


def vacancy_json(v: Vacancy, full: bool = False) -> dict:
    d = v.to_dict(full=full)
    d["level"] = predictor().level(v.fake_prob)
    if full:
        d["reasons"] = render_reasons(d["reasons"])  # подписи — на языке запроса
    return d


def visible_vacancy(vid: int) -> Vacancy:
    """Опубликованную вакансию видят все; на модерации или отклонённую — только её автор
    и модератор. Остальным отвечаем 404, чтобы не раскрывать, что такая вакансия есть."""
    v = db.session.get(Vacancy, vid)
    if v is None:
        abort(404)
    if not v.is_live:
        user = current_user()
        if user is None or not (user.role == "moderator" or user.id == v.employer_id):
            abort(404)
    return v
