"""Служебное: проверка, что сервер жив, и сведения о модели для страницы «О модели»."""
from flask import Blueprint, jsonify
from sqlalchemy import func

from ..extensions import db
from ..ml.features import CATEGORIES
from ..models import Vacancy
from .common import predictor

bp = Blueprint("meta", __name__)


@bp.get("/health")
def health():
    return jsonify(status="ok")


@bp.get("/stats")
def stats():
    """Счётчики вакансий по статусам, метрики модели и варианты выпадающих списков."""
    by_status = dict(db.session.execute(
        db.select(Vacancy.status, func.count()).group_by(Vacancy.status)).all())
    p = predictor()
    return jsonify(
        vacancies={"live": by_status.get("published", 0) + by_status.get("approved", 0),
                   "review": by_status.get("review", 0),
                   "rejected": by_status.get("rejected", 0)},
        thresholds={"review_from": p.review_from, "fake_from": p.fake_from},
        model=p.info,
        categories=CATEGORIES)
