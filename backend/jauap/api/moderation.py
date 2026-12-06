"""Модерация: подозрительные вакансии (вероятность фейка ≥ 0.3) проверяет человек."""
from flask import Blueprint, abort, current_app, jsonify, request

from ..dashboard import ghost_vacancies, model_effectiveness
from ..extensions import db
from ..models import Vacancy, now
from ..security import login_required
from ..validation import ValidationError, clean, json_body
from .common import predictor, vacancy_json
from .complaints import open_complaints_count, resolve_complaints

bp = Blueprint("moderation", __name__, url_prefix="/moderation")


@bp.get("")
@login_required("moderator")
def queue():
    """GET /api/moderation?status=review — очередь (самые подозрительные сверху)."""
    status = request.args.get("status", "review")
    if status not in ("review", "rejected", "approved"):
        abort(400)
    order = Vacancy.fake_prob.desc() if status == "review" else Vacancy.moderated_at.desc()
    rows = Vacancy.query.filter_by(status=status).order_by(order).limit(200)
    return jsonify([{**vacancy_json(v), "moderator_comment": v.moderator_comment,
                     "moderated_at": v.moderated_at.isoformat() if v.moderated_at else None}
                    for v in rows])


@bp.get("/dashboard")
@login_required("moderator")
def dashboard():
    """Сводка для модератора: что модель сделала сама и насколько она права на практике."""
    cfg = current_app.config
    info = predictor().info
    return jsonify(
        model=model_effectiveness(cfg["REVIEW_FROM"], cfg["FAKE_FROM"]),
        test_metrics=info["metrics"]["XGBoost"],   # для сравнения: как модель вела себя на тесте
        thresholds={"review_from": cfg["REVIEW_FROM"], "fake_from": cfg["FAKE_FROM"]},
        ghost_days=cfg["GHOST_DAYS"],
        ghosts=ghost_vacancies(cfg["GHOST_DAYS"]),
        complaints=open_complaints_count(),
        top_suspicious=[vacancy_json(v) for v in Vacancy.query.filter_by(status="review")
                        .order_by(Vacancy.fake_prob.desc()).limit(5)])


@bp.patch("/<int:vid>")
@login_required("moderator")
def decide(vid):
    v = db.session.get(Vacancy, vid)
    if v is None:
        abort(404)
    data = clean(json_body(), {"decision": {"required": True, "choices": ["approved", "rejected"]},
                               "comment": {"max": 500}})
    if data["decision"] == "rejected" and not data["comment"]:
        raise ValidationError({"comment": "Укажите причину отказа — её увидит работодатель"})
    v.status, v.moderator_comment, v.moderated_at = data["decision"], data["comment"], now()
    resolve_complaints(v)
    db.session.commit()
    return jsonify(vacancy_json(v, full=True))
