"""Вакансии: лента с поиском и страницами, карточка, создание с проверкой моделью."""
from flask import Blueprint, abort, current_app, jsonify, request
from sqlalchemy import func, or_

from ..extensions import db, limiter
from ..ml.features import CATEGORIES
from ..ml.predictor import load_test_rows, row_to_vacancy
from ..models import LIVE_STATUSES, Application, Vacancy
from ..security import current_user, login_required
from ..validation import clean, json_body, page_args
from .common import predictor, vacancy_json, visible_vacancy

bp = Blueprint("vacancies", __name__)

VACANCY_RULES = {
    "title": {"required": True, "max": 150},
    "company": {"max": 120},
    "location": {"max": 120},
    "salary_range": {"max": 60},
    "company_profile": {"max": 5000},
    "description": {"required": True, "min": 30, "max": 10000},
    "requirements": {"max": 5000},
    "benefits": {"max": 5000},
    **{f: {"choices": values} for f, values in CATEGORIES.items()},
    "has_company_logo": {"type": bool},
    "has_questions": {"type": bool},
    "telecommuting": {"type": bool},
}

SORTS = {"new": Vacancy.id.desc(), "trust": Vacancy.fake_prob.asc()}


@bp.get("/vacancies")
def list_vacancies():
    """GET /api/vacancies?q=python&employment_type=Full-time&remote=1&sort=trust&page=2"""
    query = Vacancy.query.filter(Vacancy.status.in_(LIVE_STATUSES))
    q = request.args.get("q", "").strip()[:100]
    if q:
        # autoescape: символы % и _ в запросе ищутся как обычные символы
        query = query.filter(or_(Vacancy.title.contains(q, autoescape=True),
                                 Vacancy.location.contains(q, autoescape=True),
                                 Vacancy.company.contains(q, autoescape=True)))
    if request.args.get("employment_type") in CATEGORIES["employment_type"]:
        query = query.filter(Vacancy.employment_type == request.args["employment_type"])
    if request.args.get("remote") == "1":
        query = query.filter(Vacancy.telecommuting.is_(True))
    query = query.order_by(SORTS.get(request.args.get("sort"), SORTS["new"]))

    page, per_page = page_args()
    result = query.paginate(page=page, per_page=per_page, error_out=False)
    return jsonify(items=[vacancy_json(v) for v in result.items], total=result.total,
                   page=page, pages=result.pages)


@bp.get("/vacancies/<int:vid>")
def get_vacancy(vid):
    v = visible_vacancy(vid)
    data = vacancy_json(v, full=True)
    data["employer"] = {"name": v.employer.name, "company": v.employer.company} if v.employer else None
    data["thresholds"] = {"review_from": predictor().review_from, "fake_from": predictor().fake_from}
    user = current_user()
    data["is_owner"] = bool(user and user.id == v.employer_id)
    if user and (data["is_owner"] or user.role == "moderator"):
        data["applications_count"] = len(v.applications)
    if user and user.role == "seeker":
        data["my_application"] = next(
            (a.to_dict() for a in v.applications if a.seeker_id == user.id), None)
    return jsonify(data)


@bp.post("/vacancies")
@login_required("employer")
def create_vacancy():
    data = clean(json_body(), VACANCY_RULES)
    if not data["company"]:
        data["company"] = current_user().company or ""
    prob, reasons, _ = predictor().analyze(data)
    status = predictor().status_for(prob)
    v = Vacancy(**data, employer_id=current_user().id, fake_prob=prob, reasons=reasons,
                status=status, flagged=status == "review")
    db.session.add(v)
    db.session.commit()
    return jsonify(vacancy_json(v, full=True)), 201


@bp.delete("/vacancies/<int:vid>")
@login_required("employer")
def delete_vacancy(vid):
    v = db.session.get(Vacancy, vid)
    if v is None or v.employer_id != current_user().id:  # удалить можно только свою
        abort(404)
    db.session.delete(v)
    db.session.commit()
    return "", 204


@bp.get("/vacancies/mine")
@login_required("employer")
def my_vacancies():
    """Вакансии работодателя со счётчиками откликов (всего / без ответа)."""
    counts = dict(db.session.execute(
        db.select(Application.vacancy_id, func.count())
        .join(Vacancy).where(Vacancy.employer_id == current_user().id)
        .group_by(Application.vacancy_id)).all())
    waiting = dict(db.session.execute(
        db.select(Application.vacancy_id, func.count())
        .join(Vacancy).where(Vacancy.employer_id == current_user().id,
                             Application.status == "sent")
        .group_by(Application.vacancy_id)).all())
    rows = Vacancy.query.filter_by(employer_id=current_user().id).order_by(Vacancy.id.desc())
    return jsonify([{**vacancy_json(v), "applications": counts.get(v.id, 0),
                     "unanswered": waiting.get(v.id, 0)} for v in rows])


@bp.post("/predict")
@login_required("employer")
@limiter.limit("30 per minute")
def predict():
    """Проверка вакансии до публикации: ничего не сохраняет, только считает индекс доверия."""
    rules = {k: {**r, "required": False, "min": 0} if "type" not in r else r
             for k, r in VACANCY_RULES.items()}
    data = clean(json_body(), rules)
    prob, reasons, text_info = predictor().analyze(data)
    return jsonify(fake_prob=round(prob, 3), level=predictor().level(prob), reasons=reasons,
                   text=text_info)


@bp.get("/examples/<kind>")
@login_required("employer")
def example(kind):
    """Для демонстрации: случайная живая или фейковая вакансия из тестовой выборки."""
    if kind not in ("real", "fake"):
        abort(404)
    cfg = current_app.config
    if not cfg["DATA_CSV"].exists():
        abort(404, "Файл датасета не найден (data/fake_job_postings.csv)")
    rows = load_test_rows(cfg["DATA_CSV"], cfg["MODEL_DIR"] / "test_ids.json")
    row = rows[rows.fraudulent == (kind == "fake")].sample(1).iloc[0]
    # vacancy — поля для формы; label — настоящая метка из датасета, чтобы сравнить с моделью
    return jsonify(vacancy=row_to_vacancy(row), label=kind)
