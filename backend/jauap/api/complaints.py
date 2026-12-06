"""Жалобы соискателей на опубликованные вакансии.

Модель пропускает примерно каждый пятый фейк. Жалобы — второй рубеж: вакансия с жалобами
попадает в очередь модератора (вкладка «Жалобы»). Если модератор снимет её с публикации,
на сводке это засчитывается как пропуск модели.
"""
from flask import Blueprint, abort, jsonify
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from ..extensions import db, limiter
from ..i18n import t
from ..models import COMPLAINT_REASONS, LIVE_STATUSES, Complaint, Vacancy
from ..security import current_user, login_required
from ..validation import ValidationError, clean, json_body
from .common import vacancy_json

bp = Blueprint("complaints", __name__)


@bp.get("/complaint-reasons")
def reasons():
    return jsonify({key: t(f"complaint_{key}") for key in COMPLAINT_REASONS})


@bp.post("/vacancies/<int:vid>/complaints")
@login_required("seeker")
@limiter.limit("10 per hour")
def complain(vid):
    v = db.session.get(Vacancy, vid)
    if v is None or not v.is_live:  # пожаловаться можно только на опубликованную
        abort(404)
    data = clean(json_body(), {"reason": {"required": True, "choices": list(COMPLAINT_REASONS)},
                               "comment": {"max": 500}})
    if data["reason"] == "other" and not data["comment"]:
        raise ValidationError({"comment": t("complaint_comment")})
    c = Complaint(vacancy_id=v.id, user_id=current_user().id, **data)
    db.session.add(c)
    try:
        db.session.commit()
    except IntegrityError:  # одна жалоба от человека на вакансию
        db.session.rollback()
        abort(409, t("already_complained"))
    return jsonify(c.to_dict()), 201


@bp.get("/moderation/complaints")
@login_required("moderator")
def complained():
    """Опубликованные вакансии с неразобранными жалобами: больше жалоб — выше в списке."""
    rows = db.session.execute(
        db.select(Vacancy, func.count(Complaint.id))
        .join(Complaint)
        .where(Vacancy.status.in_(LIVE_STATUSES), Complaint.resolved.is_(False))
        .group_by(Vacancy.id)
        .order_by(func.count(Complaint.id).desc(), Vacancy.fake_prob.desc())
        .limit(200)).all()
    out = []
    for v, count in rows:
        open_ = [c for c in v.complaints if not c.resolved]
        out.append({**vacancy_json(v), "complaints_count": count,
                    "complaint_reasons": sorted({c.to_dict()["reason_text"] for c in open_})})
    return jsonify(out)


def open_complaints_count() -> int:
    return db.session.scalar(
        db.select(func.count(func.distinct(Complaint.vacancy_id)))
        .join(Vacancy)
        .where(Vacancy.status.in_(LIVE_STATUSES), Complaint.resolved.is_(False))) or 0


def resolve_complaints(v: Vacancy):
    """Модератор принял решение по вакансии — её жалобы считаются разобранными."""
    for c in v.complaints:
        c.resolved = True
