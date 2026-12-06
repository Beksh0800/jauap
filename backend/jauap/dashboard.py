"""Эффективность модели на практике — данные для дашборда модератора.

Модель проверяет каждую вакансию при публикации. Подозрительные (≥ 0.3) уходят человеку.
Решение модератора — «правильный ответ», с которым сравниваем решение модели:
  - модель отправила на проверку, модератор отклонил   → модель права (верная тревога);
  - модель отправила на проверку, модератор одобрил    → ложная тревога;
  - модель опубликовала сразу, модератор потом снял    → пропуск модели.
"""
from datetime import timedelta

from sqlalchemy import func

from .extensions import db
from .models import LIVE_STATUSES, Application, Vacancy, now


def share(part: int, whole: int):
    return round(part / whole, 3) if whole else None


def model_effectiveness(review_from: float, fake_from: float) -> dict:
    rows = db.session.execute(
        db.select(Vacancy.fake_prob, Vacancy.status, Vacancy.flagged)).all()
    total = len(rows)
    flagged = [r for r in rows if r.flagged]
    decided = [r for r in flagged if r.status in ("approved", "rejected")]
    confirmed = sum(r.status == "rejected" for r in decided)
    missed = sum(1 for r in rows if not r.flagged and r.status == "rejected")

    def by_level(low, high):
        """Как часто модератор соглашается с моделью в данной зоне вероятности."""
        part = [r for r in decided if low <= r.fake_prob < high]
        rejected = sum(r.status == "rejected" for r in part)
        return {"decided": len(part), "rejected": rejected, "precision": share(rejected, len(part))}

    # Гистограмма вероятностей: 10 столбиков по 0.1
    histogram = [0] * 10
    for r in rows:
        histogram[min(int(r.fake_prob * 10), 9)] += 1

    return {
        "checked": total,                                   # проверено моделью
        "auto_published": total - len(flagged),             # опубликовано без человека
        "flagged": len(flagged),                            # отправлено на проверку
        "pending": sum(r.status == "review" for r in rows),  # ждут решения сейчас
        "likely_fake": sum(r.fake_prob >= fake_from for r in rows),
        "workload_saved": share(total - len(flagged), total),  # доля, которую не надо смотреть
        "decided": len(decided),
        "confirmed": confirmed,                             # модель права
        "false_alarms": len(decided) - confirmed,           # модель ошиблась (зря подняла тревогу)
        "missed": missed,                                   # модель пропустила фейк
        "precision": share(confirmed, len(decided)),        # точность на практике
        "recall": share(confirmed, confirmed + missed),     # какую долю фейков модель поймала
        "levels": {"fake": by_level(fake_from, 1.01), "review": by_level(review_from, fake_from)},
        "histogram": histogram,
    }


def ghost_vacancies(days: int, limit: int = 20) -> list[dict]:
    """«Призрачные» вакансии: опубликованы, но на отклики не отвечают дольше `days` дней.
    Нарушают главное правило «Жауап» — каждый отклик получает ответ."""
    border = now() - timedelta(days=days)
    rows = db.session.execute(
        db.select(Vacancy, func.count(Application.id), func.min(Application.created_at))
        .join(Application)
        .where(Vacancy.status.in_(LIVE_STATUSES), Application.status == "sent",
               Application.created_at < border)
        .group_by(Vacancy.id)
        .order_by(func.min(Application.created_at))
        .limit(limit)).all()
    return [{"id": v.id, "title": v.shown("title"), "company": v.company, "waiting": count,
             "days": (now() - oldest).days} for v, count, oldest in rows]
