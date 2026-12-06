"""Отклики: соискатель откликается, работодатель обязан ответить (приглашение или отказ)."""
from flask import Blueprint, abort, jsonify
from sqlalchemy.exc import IntegrityError

from ..extensions import db, limiter
from ..i18n import t
from ..models import Application, Vacancy, now
from ..security import current_user, login_required
from ..validation import clean, json_body

bp = Blueprint("applications", __name__)


@bp.post("/vacancies/<int:vid>/applications")
@login_required("seeker")
@limiter.limit("20 per hour")
def apply(vid):
    v = db.session.get(Vacancy, vid)
    if v is None or not v.is_live:  # откликнуться можно только на опубликованную
        abort(404)
    data = clean(json_body(), {"cover_letter": {"max": 3000}})
    app_ = Application(vacancy_id=v.id, seeker_id=current_user().id,
                       cover_letter=data["cover_letter"])
    db.session.add(app_)
    try:
        db.session.commit()
    except IntegrityError:  # уникальность (вакансия, соискатель) проверяет сама база
        db.session.rollback()
        abort(409, t("already_applied"))
    return jsonify(app_.to_dict()), 201


@bp.get("/applications/mine")
@login_required("seeker")
def my_applications():
    rows = Application.query.filter_by(seeker_id=current_user().id) \
        .order_by(Application.id.desc())
    return jsonify([a.to_dict() for a in rows])


@bp.get("/vacancies/<int:vid>/applications")
@login_required("employer")
def vacancy_applications(vid):
    v = db.session.get(Vacancy, vid)
    if v is None or v.employer_id != current_user().id:  # чужие отклики не видны
        abort(404)
    return jsonify([a.to_dict() for a in
                    sorted(v.applications, key=lambda a: (a.status != "sent", -a.id))])


@bp.patch("/applications/<int:aid>")
@login_required("employer")
def reply(aid):
    a = db.session.get(Application, aid)
    if a is None or a.vacancy.employer_id != current_user().id:
        abort(404)
    data = clean(json_body(), {"status": {"required": True, "choices": ["invited", "declined"]},
                               "reply": {"required": True, "max": 2000}})
    a.status, a.reply, a.replied_at = data["status"], data["reply"], now()
    db.session.commit()
    return jsonify(a.to_dict())
