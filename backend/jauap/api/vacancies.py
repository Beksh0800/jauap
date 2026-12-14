"""Вакансии: лента с поиском и фильтрами, карточка, создание и правка с проверкой моделью,
избранное соискателя."""
from flask import Blueprint, abort, current_app, jsonify, request
from sqlalchemy import func, or_

from ..extensions import db, limiter
from ..i18n import lang, t
from ..ml.features import CATEGORIES
from ..ml.predictor import load_test_rows, render_reasons, row_to_vacancy
from ..models import LIVE_STATUSES, Application, SavedVacancy, Vacancy, VacancyTranslation, now
from ..security import current_user, login_required
from ..seed import demo_translations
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


def saved_ids() -> set[int]:
    """id вакансий в избранном у текущего соискателя (для отметки в ленте)."""
    user = current_user()
    if not user or user.role != "seeker":
        return set()
    return set(db.session.scalars(
        db.select(SavedVacancy.vacancy_id).where(SavedVacancy.user_id == user.id)))


def choices(name: str, allowed: list[str]) -> list[str]:
    """Несколько значений одного фильтра: ?employment_type=Full-time&employment_type=Contract.
    Неизвестные значения отбрасываются."""
    return [v for v in request.args.getlist(name) if v in allowed]


@bp.get("/vacancies")
def list_vacancies():
    """GET /api/vacancies?q=python&employment_type=Full-time&experience=Entry%20level
    &remote=1&salary=1&sort=trust&page=2"""
    query = Vacancy.query.filter(Vacancy.status.in_(LIVE_STATUSES))
    q = request.args.get("q", "").strip()[:100]
    if q:
        # autoescape: символы % и _ в запросе ищутся как обычные символы
        # Ищем и в оригинале, и в переводах демо-вакансий (по-русски и по-казахски)
        translated = db.select(VacancyTranslation.vacancy_id).where(
            VacancyTranslation.search.contains(q.lower(), autoescape=True))
        # icontains: без учёта регистра и в SQLite, и в PostgreSQL (там LIKE различает регистр)
        query = query.filter(or_(Vacancy.id.in_(translated), *(
            field.icontains(q, autoescape=True) for field in (
                Vacancy.title, Vacancy.location, Vacancy.company, Vacancy.description))))
    if types := choices("employment_type", CATEGORIES["employment_type"]):
        query = query.filter(Vacancy.employment_type.in_(types))
    if levels := choices("experience", CATEGORIES["required_experience"]):
        query = query.filter(Vacancy.required_experience.in_(levels))
    if request.args.get("remote") == "1":
        query = query.filter(Vacancy.telecommuting.is_(True))
    if request.args.get("salary") == "1":
        query = query.filter(Vacancy.salary_range != "")
    query = query.order_by(SORTS.get(request.args.get("sort"), SORTS["new"]))

    page, per_page = page_args()
    result = query.paginate(page=page, per_page=per_page, error_out=False)
    saved = saved_ids()
    return jsonify(items=[{**vacancy_json(v), "saved": v.id in saved} for v in result.items],
                   total=result.total, page=page, pages=result.pages)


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
        data["saved"] = v.id in saved_ids()
        data["my_complaint"] = any(c.user_id == user.id for c in v.complaints)
    if user and user.role == "moderator":
        data["complaints"] = [c.to_dict() for c in v.complaints if not c.resolved]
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


@bp.put("/vacancies/<int:vid>")
@login_required("employer")
def update_vacancy(vid):
    """Правка своей вакансии. Модель проверяет текст заново:
    - низкий риск — вакансия остаётся (или становится) опубликованной;
    - высокий риск — снова уходит модератору;
    - отклонённая вакансия после правки всегда идёт к модератору, иначе отказ можно
      обойти, переписав текст так, чтобы модель пропустила."""
    v = db.session.get(Vacancy, vid)
    if v is None or v.employer_id != current_user().id:
        abort(404)
    data = clean(json_body(), VACANCY_RULES)
    prob, reasons, _ = predictor().analyze(data)
    for field, value in data.items():
        setattr(v, field, value)
    v.fake_prob, v.reasons = prob, reasons
    v.translations.clear()  # текст изменился — старый перевод ему больше не соответствует
    v.flagged = predictor().status_for(prob) == "review"
    if v.status == "rejected" or v.flagged:
        v.status, v.moderated_at, v.moderator_comment = "review", None, ""
    else:
        v.status = "published"
    db.session.commit()
    return jsonify(vacancy_json(v, full=True))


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
    return jsonify(fake_prob=round(prob, 3), level=predictor().level(prob),
                   reasons=render_reasons(reasons),
                   text=text_info)


@bp.get("/examples/<kind>")
@login_required("employer")
def example(kind):
    """Для демонстрации: случайная живая или фейковая вакансия из тестовой выборки.
    Если есть переводы демо-вакансий (tool/demo_translations), берётся одна из них
    и тексты подставляются на языке интерфейса (русский или казахский)."""
    if kind not in ("real", "fake"):
        abort(404)
    cfg = current_app.config
    if not cfg["DATA_CSV"].exists():
        abort(404, t("no_dataset"))
    rows = load_test_rows(cfg["DATA_CSV"], cfg["MODEL_DIR"] / "test_ids.json")
    rows = rows[rows.fraudulent == (kind == "fake")]
    translations = demo_translations(cfg)
    # Сначала — вакансии, переведённые полностью, вместе с городом: они для показа на защите
    full = [j for j, e in translations.items() if "location" in e.get(lang(), {})]
    for pool in (full, list(translations)):
        candidates = rows[rows.job_id.isin(pool)]
        if not candidates.empty:
            break
    else:  # переводов нет — вакансия в оригинале, на английском
        candidates = rows
    row = candidates.sample(1).iloc[0]
    vacancy = row_to_vacancy(row)
    vacancy.update(translations.get(int(row.job_id), {}).get(lang(), {}))
    # vacancy — поля для формы; label — настоящая метка из датасета, чтобы сравнить с моделью
    return jsonify(vacancy=vacancy, label=kind)


@bp.get("/saved")
@login_required("seeker")
def saved_list():
    """Избранное: новые сверху. Снятые с публикации остаются в списке с пометкой."""
    rows = db.session.execute(
        db.select(Vacancy, SavedVacancy.created_at).join(SavedVacancy)
        .where(SavedVacancy.user_id == current_user().id)
        .order_by(SavedVacancy.created_at.desc(), Vacancy.id.desc())).all()
    return jsonify([{**vacancy_json(v), "saved": True, "saved_at": at.isoformat()}
                    for v, at in rows])


@bp.put("/vacancies/<int:vid>/saved")
@login_required("seeker")
def save(vid):
    v = db.session.get(Vacancy, vid)
    if v is None or not v.is_live:
        abort(404)
    if db.session.get(SavedVacancy, (current_user().id, vid)) is None:
        db.session.add(SavedVacancy(user_id=current_user().id, vacancy_id=vid, created_at=now()))
        db.session.commit()
    return "", 204


@bp.delete("/vacancies/<int:vid>/saved")
@login_required("seeker")
def unsave(vid):
    item = db.session.get(SavedVacancy, (current_user().id, vid))
    if item is not None:
        db.session.delete(item)
        db.session.commit()
    return "", 204
