"""Демо-данные: `flask --app run seed` — пользователи трёх ролей, вакансии из тестовой выборки
(модель их не видела при обучении), часть уже разобрана модератором, есть отклики."""
import json
import random
from datetime import timedelta

import click
from flask import current_app

from .extensions import db
from .ml.predictor import FIELDS, load_test_rows, row_to_vacancy
from .models import (Application, Complaint, SavedVacancy, User, Vacancy, VacancyTranslation,
                     now)

DEMO_PASSWORD = "demo12345"  # только для локальной демонстрации
DEMO_USERS = [
    ("moderator@jauap.kz", "Модератор Айгерим", "moderator", ""),
    ("employer@jauap.kz", "Ержан (HR)", "employer", "Demo Company"),
    ("employer2@jauap.kz", "Сауле (HR)", "employer", "Steppe Logistics"),
    ("seeker@jauap.kz", "Дана", "seeker", ""),
    ("seeker2@jauap.kz", "Арман", "seeker", ""),
]
N_REAL, N_FAKE = 90, 20


def demo_sample(cfg):
    """Демо-вакансии: N_REAL настоящих и N_FAKE фейковых из тестовой выборки.
    Одна функция для seed и для экспорта переводов (tool/export_demo.py), чтобы они не разошлись."""
    rows = load_test_rows(cfg["DATA_CSV"], cfg["MODEL_DIR"] / "test_ids.json")
    return (rows[rows.fraudulent == 0].sample(N_REAL, random_state=1),
            rows[rows.fraudulent == 1].sample(N_FAKE, random_state=1))


def demo_translations(cfg) -> dict:
    """{job_id: {"ru": {"title": ...}, "kk": {...}}} из tool/demo_translations/<job_id>.json.
    Нет папки — пустой словарь: вакансии просто показываются в оригинале."""
    folder = cfg["DEMO_TRANSLATIONS"]
    result = {}
    for path in sorted(folder.glob("*.json")) if folder.exists() else []:
        data = json.loads(path.read_text(encoding="utf-8"))
        entry = {}
        for field, texts in data["fields"].items():
            for lang in ("ru", "kk"):
                if texts.get(lang, "").strip():
                    entry.setdefault(lang, {})[field] = texts[lang]
        result[int(data["job_id"])] = entry
    return result


def attach_translations(v, entry):
    """Заменить переводы вакансии на entry ({lang: {field: text}})."""
    v.translations = [VacancyTranslation(lang=lang, field=field, text=text)
                      for lang, fields in (entry or {}).items() for field, text in fields.items()]


def register_commands(app):
    @app.cli.command("seed")
    @click.option("--reset", is_flag=True, help="Удалить все данные перед заполнением")
    def seed(reset):
        if reset:
            db.drop_all()
            db.create_all()
        if User.query.first():
            click.echo("База уже заполнена. Для пересоздания: flask --app run seed --reset")
            return
        rnd = random.Random(7)
        users = []
        for email, name, role, company in DEMO_USERS:
            u = User(email=email, name=name, role=role, company=company)
            u.set_password(DEMO_PASSWORD)
            users.append(u)
        db.session.add_all(users)
        db.session.flush()
        employers = [u for u in users if u.role == "employer"]
        seekers = [u for u in users if u.role == "seeker"]

        real, fake = demo_sample(current_app.config)
        sample = (real, fake)
        translations = demo_translations(current_app.config)
        predictor = current_app.extensions["predictor"]

        vacancies = []
        for part in sample:
            for _, row in part.iterrows():
                data = row_to_vacancy(row)
                prob, reasons, _ = predictor.analyze(data)
                employer = rnd.choice(employers)
                data["company"] = employer.company
                status = predictor.status_for(prob)
                v = Vacancy(**data, employer_id=employer.id, fake_prob=prob, reasons=reasons,
                            status=status, flagged=status == "review",
                            created_at=now() - timedelta(days=rnd.randint(0, 30),
                                                         hours=rnd.randint(0, 23)))
                v.is_fake_truth = bool(row["fraudulent"])  # настоящая метка, в базу не пишется
                attach_translations(v, translations.get(int(row["job_id"])))
                vacancies.append(v)
        rnd.shuffle(vacancies)

        # Модератор уже разобрал 2/3 очереди. Решение = настоящая метка датасета:
        # в жизни именно человек устанавливает истину, с ней и сравниваем модель.
        flagged = [v for v in vacancies if v.flagged]
        for v in flagged[: len(flagged) * 2 // 3]:
            moderate(v, v.is_fake_truth, rnd)
        # Фейки, которые модель пропустила, «снимаются по жалобам» — это пропуски модели
        for v in vacancies:
            if not v.flagged and v.is_fake_truth:
                moderate(v, True, rnd, comment="Снята по жалобам соискателей")

        db.session.add_all(vacancies)
        db.session.flush()

        # Отклики: часть с ответом, часть без ответа больше 7 дней («призрачные» вакансии)
        live = [v for v in vacancies if v.is_live]
        for v in rnd.sample(live, 14):
            for seeker in rnd.sample(seekers, rnd.randint(1, 2)):
                days = rnd.randint(1, 20)
                a = Application(vacancy_id=v.id, seeker_id=seeker.id,
                                cover_letter="Здравствуйте! Хочу на эту позицию.",
                                created_at=now() - timedelta(days=days))
                if rnd.random() < 0.5:
                    a.status = rnd.choice(["invited", "declined"])
                    a.reply = ("Приглашаем на собеседование" if a.status == "invited"
                               else "Спасибо, но мы выбрали другого кандидата")
                    a.replied_at = a.created_at + timedelta(days=rnd.randint(0, min(days, 3)))
                db.session.add(a)

        # Жалобы: на пропущенные моделью фейки (уже разобраны — по ним вакансию сняли)
        # и неразобранные на самые «серые» опубликованные вакансии — для вкладки «Жалобы»
        for v in vacancies:
            if not v.flagged and v.status == "rejected":
                for seeker in seekers:
                    db.session.add(Complaint(vacancy_id=v.id, user_id=seeker.id, reason="payment",
                                             resolved=True, created_at=v.moderated_at))
        for v, reason in zip(sorted(live, key=lambda v: -v.fake_prob)[:3],
                             ("too_good", "no_company", "ghost")):
            for seeker in seekers[: 2 if reason == "too_good" else 1]:
                db.session.add(Complaint(vacancy_id=v.id, user_id=seeker.id, reason=reason,
                                         created_at=now() - timedelta(hours=rnd.randint(1, 48))))

        # Избранное первого соискателя
        for v in rnd.sample(live, 4):
            db.session.add(SavedVacancy(user_id=seekers[0].id, vacancy_id=v.id,
                                        created_at=now() - timedelta(days=rnd.randint(0, 5))))
        db.session.commit()
        click.echo(f"Готово: {len(vacancies)} вакансий, {len(live)} опубликовано, "
                   f"{len(flagged)} отправлено моделью на проверку. "
                   f"Пароль всех демо-пользователей: {DEMO_PASSWORD}")

    @app.cli.command("translate-demo")
    def translate_demo():
        """Загрузить (или обновить) переводы демо-вакансий в уже заполненную базу.
        Вакансия узнаётся по точному совпадению названия и описания с датасетом, поэтому
        изменённые работодателем вакансии пропускаются: их текст уже не совпадает с переводом."""
        cfg = current_app.config
        translations = demo_translations(cfg)
        by_text = {}
        for part in demo_sample(cfg):
            for _, row in part.iterrows():
                data = row_to_vacancy(row)
                by_text[(data["title"].strip(), data["description"].strip())] = int(row["job_id"])
        updated = 0
        for v in Vacancy.query.all():
            job_id = by_text.get((v.title.strip(), v.description.strip()))
            if job_id in translations:
                attach_translations(v, translations[job_id])
                updated += 1
        db.session.commit()
        click.echo(f"Переводы загружены: {updated} вакансий (файлов перевода: {len(translations)})")

    @app.cli.command("recheck")
    def recheck():
        """Пересобрать объяснения модели у вакансий, сохранённых до перевода на казахский:
        раньше в базе лежала готовая русская фраза, теперь — признак и его значение."""
        predictor = current_app.extensions["predictor"]
        old = [v for v in Vacancy.query.all() if any("feature" not in r for r in v.reasons or [])]
        for v in old:
            data = {f: getattr(v, f) for f in FIELDS}
            # Вероятность и статус не трогаем: решение уже принято, меняется только объяснение
            _, v.reasons, _ = predictor.analyze(data)
        db.session.commit()
        click.echo(f"Обновлено объяснений: {len(old)}")


def moderate(v, is_fake, rnd, comment=None):
    v.status = "rejected" if is_fake else "approved"
    v.moderator_comment = comment or ("Признаки мошенничества: нет данных о компании, "
                                      "обещания лёгкого заработка" if is_fake else "")
    v.moderated_at = v.created_at + timedelta(hours=rnd.randint(1, 30))
